/* What Cloudflare runs: the app itself (worker.js, which the tests and the practice copy also run) and one private door. */
import { WorkerEntrypoint } from "cloudflare:workers";
export { default } from "./worker.js";

/* Private door for Ade's back office app (a service binding, not on the internet). Only ever his own website's enquiries. */
export class OwnSite extends WorkerEntrypoint {
  async enquiries(since = "") {
    return (await this.env.DB.prepare("SELECT id,name,phone,email,message,service,source,status,created_at FROM enquiries WHERE site='standage-digital' AND created_at>=? ORDER BY created_at LIMIT 500").bind(String(since)).all()).results;
  }
  async answered(id) {
    const at = new Date().toISOString();
    return !!(await this.env.DB.prepare("UPDATE enquiries SET status='replied',replied_at=?,read_at=COALESCE(read_at,?) WHERE id=? AND site='standage-digital' AND status='new' RETURNING id").bind(at, at, String(id)).first());
  }
}
