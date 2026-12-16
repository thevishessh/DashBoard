import "server-only";
import { getSql } from "@/lib/db/client";
import type { IdCard } from "./cards";

/** Replaces every card with the Sheet's current rows in one transaction, so readers never see half a sync. */
export async function replaceCards(cards: IdCard[]): Promise<number> {
  const sql = getSql();
  const col = <K extends keyof IdCard>(k: K) => cards.map((c) => c[k]);
  await sql.transaction([
    sql`DELETE FROM id_cards`,
    sql`
      INSERT INTO id_cards (programme, uid, name, printing, delivered)
      SELECT * FROM unnest(${col("programme")}::text[], ${col("uid")}::text[], ${col("name")}::text[], ${col("printing")}::text[], ${col("delivered")}::text[])`,
  ]);
  return cards.length;
}

export async function listCards(): Promise<{ cards: IdCard[]; syncedAt: string | null }> {
  const rows = await getSql()`SELECT programme, uid, name, printing, delivered, synced_at FROM id_cards ORDER BY programme, uid`;
  const latest = rows.reduce<number>((m, r) => Math.max(m, new Date(r.synced_at as string).getTime()), 0);
  return {
    cards: rows.map((r) => ({ programme: r.programme, uid: r.uid, name: r.name, printing: r.printing, delivered: r.delivered }) as IdCard),
    syncedAt: latest ? new Date(latest).toISOString() : null,
  };
}
