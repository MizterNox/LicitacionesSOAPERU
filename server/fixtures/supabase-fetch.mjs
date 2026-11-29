const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('https://auth-fixture.example.invalid/')) {
    if (String(url).endsWith('/settings')) return Response.json({external:{google:true}});
    if (options.headers.Authorization !== 'Bearer test-user-access') return Response.json({}, {status:401});
    return Response.json({id:'22222222-2222-4222-8222-222222222222',email:'monitor@example.invalid',
      email_confirmed_at:'2026-11-28T12:00:00Z',user_metadata:{rol:'admin',full_name:'Monitor'},
      identities:[{provider:'google',identity_data:{email:'monitor@example.invalid',email_verified:true}}]});
  }
  return originalFetch(url, options);
};
