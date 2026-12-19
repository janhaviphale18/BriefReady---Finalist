export function healthPayload() {
  return {
    ok: true,
    service: 'briefready',
    mode: 'local-first',
    projectStorage: 'browser-localStorage',
    serverStoresProjectData: false
  };
}
