type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/** The Data API caps every answer (1,000 rows by default). Read on until a page is empty; the query needs a stable order. */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>, size = 1000): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const { data, error } = await page(all.length, all.length + size - 1);
    if (error) throw error;
    if (!data?.length) return all;
    all.push(...data);
  }
}
