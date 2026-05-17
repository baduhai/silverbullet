import { clientStore, editor } from "@silverbulletmd/silverbullet/syscalls";

export async function toggleHelixMode() {
  let helixMode = await clientStore.get("helixMode");
  helixMode = !helixMode;
  if (helixMode) {
    await editor.setUiOption("vimMode", false);
    await clientStore.set("vimMode", false);
  }
  await editor.setUiOption("helixMode", helixMode);
  await clientStore.set("helixMode", helixMode);
}
