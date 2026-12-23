import { z } from "zod";

// Disable Zod JIT compilation before schema modules initialize so strict CSP never sees `new Function("")`.
z.config({ jitless: true });
