// Demo modunun web önizlemesi (ekran görüntüsü ve göz kontrolü): dist-demo/
import { spawnSync } from "node:child_process";
const r = spawnSync("npx expo export --platform web --output-dir dist-demo", { shell: true, stdio: "inherit", env: { ...process.env, EXPO_PUBLIC_DEMO: "1" } });
process.exit(r.status ?? 1);
