import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireCron } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Determine which user to process - from user JWT (manual) or cron (all users)
    let userFilter: string | null = null;
    const authHeader = req.headers.get("authorization");
    const anonKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!;

    // First try: user JWT (anon key context)
    let isUserJwt = false;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "");
      // Not the service role key? Treat as user JWT.
      if (token !== serviceRoleKey) {
        const userClient = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: `Bearer ${token}` } },
        });
        const { data: { user } } = await userClient.auth.getUser();
        if (user) {
          userFilter = user.id;
          isUserJwt = true;
        }
      }
    }

    // If no user JWT, require cron-grade auth (service-role bearer or CRON_SECRET).
    if (!isUserJwt) {
      const cronCheck = requireCron(req);
      if (cronCheck) {
        return new Response(cronCheck.body, {
          status: cronCheck.status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }


    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    const in30Days = new Date(today.getTime() + 30 * 86400000).toISOString().split("T")[0];
    const in60Days = new Date(today.getTime() + 60 * 86400000).toISOString().split("T")[0];

    let createdCount = 0;
    let skippedCount = 0;

    // 1. KYC Document Expiry Reminders
    let kycQuery = supabase
      .from("kyc_documents")
      .select("id, client_id, created_by, document_type, expiry_date, reference")
      .not("expiry_date", "is", null)
      .lte("expiry_date", in60Days);
    if (userFilter) kycQuery = kycQuery.eq("created_by", userFilter);

    const { data: expiringDocs, error: kycErr } = await kycQuery;
    if (kycErr) throw kycErr;

    for (const doc of expiringDocs || []) {
      const isExpired = doc.expiry_date! <= todayStr;
      const isExpiringSoon = !isExpired && doc.expiry_date! <= in30Days;
      const docLabel = doc.document_type.replace(/_/g, " ");
      const title = isExpired
        ? `KYC Document Expired: ${docLabel}`
        : `KYC Document Expiring: ${docLabel}`;

      // Check if deadline already exists
      const { data: existing } = await supabase
        .from("deadlines")
        .select("id")
        .eq("client_id", doc.client_id)
        .eq("title", title)
        .eq("due_date", doc.expiry_date!)
        .maybeSingle();

      if (existing) {
        skippedCount++;
        continue;
      }

      const { error: insertErr } = await supabase.from("deadlines").insert({
        title,
        due_date: doc.expiry_date!,
        category: "other",
        client_id: doc.client_id,
        created_by: doc.created_by,
        priority: isExpired ? "urgent" : isExpiringSoon ? "high" : "medium",
        status: isExpired ? "overdue" : "pending",
        description: `${docLabel}${doc.reference ? ` (${doc.reference})` : ""} ${isExpired ? "has expired" : "is expiring soon"}. Please renew and update KYC records.`,
        recurring: false,
      });
      if (insertErr) throw insertErr;
      createdCount++;
    }

    // 2. AML Review Date Reminders
    let complianceQuery = supabase
      .from("client_compliance")
      .select("client_id, created_by, next_review_date, aml_risk")
      .not("next_review_date", "is", null)
      .lte("next_review_date", in30Days);
    if (userFilter) complianceQuery = complianceQuery.eq("created_by", userFilter);

    const { data: reviewsDue, error: compErr } = await complianceQuery;
    if (compErr) throw compErr;

    for (const comp of reviewsDue || []) {
      const isOverdue = comp.next_review_date! <= todayStr;
      const title = isOverdue
        ? `AML Review Overdue (Risk: ${comp.aml_risk})`
        : `AML Review Due (Risk: ${comp.aml_risk})`;

      const { data: existing } = await supabase
        .from("deadlines")
        .select("id")
        .eq("client_id", comp.client_id)
        .eq("title", title)
        .eq("due_date", comp.next_review_date!)
        .maybeSingle();

      if (existing) {
        skippedCount++;
        continue;
      }

      const { error: insertErr } = await supabase.from("deadlines").insert({
        title,
        due_date: comp.next_review_date!,
        category: "other",
        client_id: comp.client_id,
        created_by: comp.created_by,
        priority: isOverdue ? "urgent" : comp.aml_risk === "high" ? "high" : "medium",
        status: isOverdue ? "overdue" : "pending",
        description: `Periodic AML/KYC reassessment is ${isOverdue ? "overdue" : "due"}. Current risk level: ${comp.aml_risk}. Please conduct a new risk assessment.`,
        recurring: false,
      });
      if (insertErr) throw insertErr;
      createdCount++;
    }

    // 3. GDPR Data Retention Expiry
    let retentionQuery = supabase
      .from("client_compliance")
      .select("client_id, created_by, retention_expiry_date")
      .not("retention_expiry_date", "is", null)
      .lte("retention_expiry_date", in30Days);
    if (userFilter) retentionQuery = retentionQuery.eq("created_by", userFilter);

    const { data: retentionDue, error: retErr } = await retentionQuery;
    if (retErr) throw retErr;

    for (const ret of retentionDue || []) {
      const isOverdue = ret.retention_expiry_date! <= todayStr;
      const title = isOverdue
        ? "Data Retention Period Expired"
        : "Data Retention Period Expiring";

      const { data: existing } = await supabase
        .from("deadlines")
        .select("id")
        .eq("client_id", ret.client_id)
        .eq("title", title)
        .eq("due_date", ret.retention_expiry_date!)
        .maybeSingle();

      if (existing) {
        skippedCount++;
        continue;
      }

      const { error: insertErr } = await supabase.from("deadlines").insert({
        title,
        due_date: ret.retention_expiry_date!,
        category: "other",
        client_id: ret.client_id,
        created_by: ret.created_by,
        priority: isOverdue ? "high" : "medium",
        status: isOverdue ? "overdue" : "pending",
        description: `GDPR data retention period ${isOverdue ? "has expired" : "is expiring soon"}. Review whether client data should be anonymized or deleted per data protection policy.`,
        recurring: false,
      });
      if (insertErr) throw insertErr;
      createdCount++;
    }

    return new Response(
      JSON.stringify({ created: createdCount, skipped: skippedCount }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
