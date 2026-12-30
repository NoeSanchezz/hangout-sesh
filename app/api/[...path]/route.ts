import { handle } from "../../../lib/server/api";
import { openDb } from "../../../lib/server/open";

const run = (req: Request) => handle(req, openDb());

export { run as DELETE, run as GET, run as PATCH, run as POST, run as PUT };
