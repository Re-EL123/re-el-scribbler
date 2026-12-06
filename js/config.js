// Use same-origin API calls everywhere by default. Static-only hosts (for
// example GitHub Pages) can point at a deployed API with a meta tag or global:
// <meta name="api-base" content="https://re-el-scribbler.vercel.app/api">
const override =
  window.__SCRIBBLER_API_BASE__ ||
  document.querySelector('meta[name="api-base"]')?.content ||
  '';

export const CONFIG = {
  name: 'Re-EL Scribbler',
  version: '0.1.0',
  API_BASE: override || '/api',
  SUPABASE_URL: 'https://ptqinzavcrvnhqexkxik.supabase.co',
  SUPABASE_ANON_KEY:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0cWluemF2Y3J2bmhxZXhreGlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIyMTIyNzAsImV4cCI6MjEwNzc4ODI3MH0.WQsIZtekkYg_yeUsPBreM260G8N3S9TO8PDrjmSx5vw'
};
