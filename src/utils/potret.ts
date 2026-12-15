// expo-camera (Android) can leave takePictureAsync pending forever: the native call does nothing while the capture use case is not bound yet, and
// its result is dropped when the camera view is torn down mid-capture. Every caller waits with a deadline so one lost photo never wedges the screen.
export function denganBatasWaktu<T>(janji: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((beres, gagal) => {
    const t = setTimeout(() => gagal(new Error("batas waktu")), ms);
    janji.then(
      (v) => { clearTimeout(t); beres(v); },
      (e) => { clearTimeout(t); gagal(e); },
    );
  });
}
