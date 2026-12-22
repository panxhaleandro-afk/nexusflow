import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import Invoices from '@/pages/Invoices';

const state = vi.hoisted(() => ({
  entries: [] as any[], expenses: [] as any[],
  clients: [] as any[],
  create: vi.fn().mockResolvedValue({ id: 'invoice' }),
}));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ isFreemium: false }) }));
vi.mock('@/hooks/useInvoices', () => ({
  useInvoices: () => ({ data: [] }),
  useCreateInvoice: () => ({ mutateAsync: state.create, isPending: false }),
  useUpdateInvoice: () => ({}), useDeleteInvoice: () => ({}),
  useNextInvoiceNumber: () => async () => '2026-001',
}));
vi.mock('@/hooks/useTimeEntries', () => ({ useTimeEntries: () => ({ data: state.entries }) }));
vi.mock('@/hooks/useExpenses', () => ({ useExpenses: () => ({ data: state.expenses }) }));
vi.mock('@/hooks/useClients', () => ({ useClients: () => ({ data: state.clients }) }));
vi.mock('react-router-dom', () => ({ useSearchParams: () => [new URLSearchParams(), vi.fn()] }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: [] }) }));
vi.mock('@/hooks/useCompanyProfile', () => ({ useCompanyProfile: () => ({}) }));
vi.mock('@/hooks/useSuppliers', () => ({ useSuppliers: () => ({ data: [] }) }));
vi.mock('@/hooks/useCreditNotes', () => ({ useCreditNotes: () => ({ data: [] }) }));
vi.mock('@/hooks/usePurchaseOrders', () => ({ usePurchaseOrders: () => ({ data: [] }), useUpdatePurchaseOrder: () => ({}), useDeletePurchaseOrder: () => ({}) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/ManualInvoiceDialog', () => ({ default: () => null }));
vi.mock('@/components/InvoicePreviewDialog', () => ({ default: () => null }));
vi.mock('@/components/CreditNoteDialog', () => ({ default: () => null }));
vi.mock('@/components/PurchaseOrderDialog', () => ({ default: () => null }));
vi.mock('@/components/InvoiceNumberEditDialog', () => ({ default: () => null }));
vi.mock('@/components/MonthlyBillingCalendar', () => ({ default: () => null }));
vi.mock('@/components/QuickRebillableExpenseForm', () => ({ default: () => null }));
vi.mock('@/components/ui/select', () => ({
  Select: ({ onValueChange, children }: any) => <div><button onClick={() => onValueChange('client')}>Choose client</button>{children}</div>,
  SelectTrigger: ({ children }: any) => <div>{children}</div>,
  SelectValue: () => null, SelectContent: ({ children }: any) => <div>{children}</div>,
  SelectItem: ({ children }: any) => <div>{children}</div>,
}));

beforeEach(() => {
  state.create.mockClear();
  state.entries = [];
  window.localStorage.clear();
  state.clients = [{ id: 'client', company_name: 'Frais seuls', client_type: 'business', payment_delay_days: 30 }];
  state.expenses = [{ id: 'expense', client_id: 'client', rebillable: true, invoiced: false, amount: 50, vat_amount: 10.5, markup_percent: 10, description: 'Frais de justice', expense_date: '2026-11-15' }];
});
afterEach(cleanup);

async function open() {
  render(<Invoices />);
  fireEvent.click(screen.getByRole('button', { name: 'Depuis prestations' }));
  fireEvent.click(screen.getByRole('button', { name: 'Choose client' }));
}

describe('Expense-only manual invoicing', () => {
  it.each([false, true])('bills linked hours and expenses to TipTong, grouping=%s', async (group) => {
    state.clients = [{ id: 'client', company_name: 'TipTong', client_type: 'business', payment_delay_days: 15 }, { id: 'fedrik', company_name: 'Fedrik De Beul', client_type: 'individual', billing_client_id: 'client' }];
    state.expenses[0].client_id = 'fedrik';
    state.entries = [{ id: 'time', client_id: 'fedrik', billable: true, invoiced: false, approval_status: 'approved', duration_minutes: 90, hourly_rate: 80, date: '2026-11-15', description: 'Conseil' }, { id: 'draft', client_id: 'fedrik', billable: true, invoiced: false, approval_status: 'draft', duration_minutes: 60, hourly_rate: 80, date: '2026-11-15' }];
    window.localStorage.setItem('invoice_group_by_category', group ? '1' : '0');
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Créer la facture' }));
    await waitFor(() => expect(state.create).toHaveBeenCalledOnce());
    const payload = state.create.mock.calls[0][0];
    expect(payload).toMatchObject({ client_id: 'client', subtotal: 175, vat_amount: 36.75, total: 211.75, time_entry_ids: ['time'], expense_ids: ['expense'] });
    expect(payload.lines.every((line: any) => line.description.startsWith('Fedrik De Beul —'))).toBe(true);
    expect(state.entries[0].client_id).toBe('fedrik');
  });
  it('creates an expense-only invoice with markup, VAT and expense linkage', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Créer la facture' }));
    await waitFor(() => expect(state.create).toHaveBeenCalledOnce());
    expect(state.create.mock.calls[0][0]).toMatchObject({ client_id: 'client', subtotal: 55, vat_amount: 11.55, total: 66.55, time_entry_ids: [], expense_ids: ['expense'], lines: [{ expense_id: 'expense', line_total: 55, vat_rate: 21 }] });
  });
  it('cannot create an empty invoice when all expenses are deselected', async () => {
    await open();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Créer la facture' }));
    expect(state.create).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Créer la facture' })).toBeDisabled();
  });
  it.each([{ invoiced: true }, { rebillable: false }, { client_id: null }])('does not offer ineligible expenses: %j', (change) => {
    state.expenses = [{ ...state.expenses[0], ...change }];
    render(<Invoices />);
    expect(screen.getByRole('button', { name: 'Depuis prestations' })).toBeDisabled();
  });
  it('continues to create invoices from time entries without expenses', async () => {
    state.expenses = [];
    state.entries = [{ id: 'time', client_id: 'client', clients: { company_name: 'Frais seuls' }, billable: true, invoiced: false, approval_status: 'approved', duration_minutes: 90, hourly_rate: 80, date: '2026-11-15' }];
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Créer la facture' }));
    await waitFor(() => expect(state.create).toHaveBeenCalledOnce());
    expect(state.create.mock.calls[0][0]).toMatchObject({ subtotal: 120, vat_amount: 25.2, total: 145.2, time_entry_ids: ['time'], expense_ids: [] });
  });
  it('leaves hours without a rate unbilled and says so', async () => {
    state.expenses = [];
    const entry = { client_id: 'client', billable: true, invoiced: false, approval_status: 'approved', date: '2026-11-15' };
    state.entries = [{ ...entry, id: 'rated', duration_minutes: 20, hourly_rate: 100 }, { ...entry, id: 'unrated', duration_minutes: 120, hourly_rate: null }];
    await open();
    expect(screen.getByText(/1 prestation\(s\) sans tarif horaire/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Créer la facture' }));
    await waitFor(() => expect(state.create).toHaveBeenCalledOnce());
    expect(state.create.mock.calls[0][0]).toMatchObject({ subtotal: 33.33, vat_amount: 7, total: 40.33, time_entry_ids: ['rated'], lines: [{ quantity: 0.3333, unit_price: 100, line_total: 33.33 }] });
  });
  it('groups hours per rate, so every line multiplies back to its total', async () => {
    window.localStorage.setItem('invoice_group_by_category', '1');
    state.expenses = [];
    const entry = { client_id: 'client', billable: true, invoiced: false, approval_status: 'approved', date: '2026-11-15' };
    state.entries = [{ ...entry, id: 'a', duration_minutes: 20, hourly_rate: 100 }, { ...entry, id: 'b', duration_minutes: 50, hourly_rate: 90 }, { ...entry, id: 'c', duration_minutes: 20, hourly_rate: 100 }];
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Créer la facture' }));
    await waitFor(() => expect(state.create).toHaveBeenCalledOnce());
    expect(state.create.mock.calls[0][0].lines).toMatchObject([{ quantity: 0.6667, unit_price: 100, line_total: 66.67 }, { quantity: 0.8333, unit_price: 90, line_total: 75 }]);
  });
});
