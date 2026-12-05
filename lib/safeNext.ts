/** Куда вернуть после входа: только пути внутри сайта, иначе в кабинет. */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/cabinet";
}
