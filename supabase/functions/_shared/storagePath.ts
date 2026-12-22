/** Supabase Storage refuses characters such as é or ç in a path; the original name stays in the database. */
export function safeFileName(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]/g, "_");
}

/** The storage rules only accept a first folder equal to the signed-in user. The last part may be a raw file name. */
export function userStoragePath(userId: string, ...parts: string[]): string {
  return [userId, ...parts.slice(0, -1), safeFileName(parts[parts.length - 1])].join("/");
}
