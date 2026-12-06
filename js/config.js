const isVercelHost = /\.vercel\.app$/.test(location.hostname);
const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const isStaticHost =
  /(^|\.)github\.io$/.test(location.hostname) ||
  /(^|\.)re-el\.co\.za$/.test(location.hostname);

// Vercel and `vercel dev` serve /api from the same origin. Static hosts do not,
// so they use the deployed API instead. Override with a meta tag or global when
// hosting elsewhere:
// <meta name="api-base" content="https://re-el-scribbler.vercel.app/api">
const override =
  window.__SCRIBBLER_API_BASE__ ||
  document.querySelector('meta[name="api-base"]')?.content ||
  '';

const DEFAULT_API = 'https://re-el-scribbler.vercel.app/api';

// Features whose API endpoints are not live in every deployment yet. Enable
// them with <meta name="api-features" content="recent,profile"> or
// window.__SCRIBBLER_FEATURES__ = { recent: true, profile: true }.
const featureMeta = document.querySelector('meta[name="api-features"]')?.content || '';
const requestedFeatures = featureMeta.split(',').map((item) => item.trim()).filter(Boolean);
const featureOverride = window.__SCRIBBLER_FEATURES__ || {};

export const CONFIG = {
  name: 'Re-EL Scribbler',
  version: '0.1.0',
  API_BASE: override || (isLocal || isVercelHost ? '/api' : isStaticHost ? DEFAULT_API : '/api'),
  FEATURES: {
    recent: Boolean(featureOverride.recent) || requestedFeatures.includes('recent'),
    profile: Boolean(featureOverride.profile) || requestedFeatures.includes('profile')
  },
  SUPABASE_URL: 'https://ptqinzavcrvnhqexkxik.supabase.co',
  SUPABASE_ANON_KEY:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0cWluemF2Y3J2bmhxZXhreGlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIyMTIyNzAsImV4cCI6MjEwNzc4ODI3MH0.WQsIZtekkYg_yeUsPBreM260G8N3S9TO8PDrjmSx5vw'
};
