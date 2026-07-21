// Supabase project connection info. The "anon" key is a PUBLIC key — it is
// meant to be shipped in client code and is safe here as long as Row Level
// Security policies (see backend/schema.sql) are enabled, which restrict
// what that key is actually allowed to do. Never put the service_role key
// anywhere in this extension.
//
// Fill these in after creating your Supabase project (Phase 8 setup):
// Project Settings -> API -> Project URL / anon public key.
const MEETALERT_SUPABASE_URL = "https://ckkpzalqtkddzzusigit.supabase.co";
const MEETALERT_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNra3B6YWxxdGtkZHp6dXNpZ2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ1OTYzNjUsImV4cCI6MjEwMDE3MjM2NX0.zTMFB4nkEHl0Fuj03-HLrbsII4zY9Qcm7tFjiTrRTZA";
