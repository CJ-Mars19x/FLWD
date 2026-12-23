import { createSupabaseHandler } from "../server/supabase.mjs";
import { json } from "../server/core.mjs";
let handler;
export default {
  async fetch(request) {
    try {
      handler ||= createSupabaseHandler({
        url:process.env.SUPABASE_URL,
        secretKey:process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,
        passwordHash:process.env.FLWD_ADMIN_PASSWORD_HASH
      });
      return await handler(request);
    } catch(error) {
      // Never serialize environment variables, request bodies or secrets.
      console.error("FLWD configuration or request error:",error.name);
      return json({error:"FLWD online setup is incomplete or unavailable. Check your Vercel environment and Supabase setup."},503);
    }
  }
};
