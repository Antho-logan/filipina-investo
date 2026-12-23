import { Bitcoin, Building2, Globe, HandCoins, House, Landmark, PiggyBank, ShieldCheck, Sparkles, Sprout, Users, Wallet } from "lucide-react";
import type { KindId } from "@/lib/kinds";

const LOOK = {
  ph_stock: [Building2, "pink"],
  foreign_stock: [Globe, "sky"],
  uitf: [Users, "mint"],
  mutual_fund: [Sprout, "mint"],
  bond: [HandCoins, "butter"],
  time_deposit: [Landmark, "butter"],
  mp2: [PiggyBank, "pink"],
  vul_insurance: [ShieldCheck, "sky"],
  crypto: [Bitcoin, "butter"],
  real_estate: [House, "sky"],
  cash: [Wallet, "mint"],
  other: [Sparkles, "pink"],
} as const;

export function KindSticker({ kind }: { kind: KindId }) {
  const [Icon, tone] = LOOK[kind];
  return (
    <span className={`sticker tone-${tone}`} aria-hidden="true">
      <Icon size={22} strokeWidth={2.4} />
    </span>
  );
}
