let helixModule: typeof import("codemirror-helix") | null = null;

export async function loadHelix() {
  if (!helixModule) {
    helixModule = await import("codemirror-helix");
  }
  return helixModule;
}

export function getHelixModule() {
  return helixModule;
}
