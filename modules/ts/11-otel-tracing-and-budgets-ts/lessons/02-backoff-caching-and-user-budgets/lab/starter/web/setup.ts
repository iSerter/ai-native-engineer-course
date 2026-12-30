import * as z from "zod";

// To be faster, zod writes code while it runs. Our page doesn't allow that (see the policy in server.ts), so tell zod before the first schema is made.
z.config({ jitless: true });
