import { metin } from "@/lib/metinler";
import { girdiSinifi } from "@/lib/stiller";

export function KodGirdisi({ odakla = false }: { odakla?: boolean }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {metin.yonetim.ikiAdim.kod}
      <input name="kod" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} autoFocus={odakla} className={girdiSinifi} />
    </label>
  );
}
