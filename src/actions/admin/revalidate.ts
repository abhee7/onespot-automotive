import { revalidatePath } from "next/cache";

/** Revalidate the whole storefront (catalogue/settings changed). */
export function revalidateStore() {
  revalidatePath("/", "layout");
}

export function revalidateAdmin(...paths: string[]) {
  for (const p of paths) revalidatePath(p);
}
