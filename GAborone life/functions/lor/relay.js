// Reject requests until the audio transport is configured.
export function onRequest(){return new Response('LOR relay unavailable',{status:503,headers:{'X-LOR-Relay':'pending','Cache-Control':'no-store'}})}
