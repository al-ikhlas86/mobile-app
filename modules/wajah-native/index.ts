import type React from "react";
import { requireNativeView } from "expo";
import type { ViewProps } from "react-native";
import type { AnalisisWajah } from "../../src/utils/faceGeometry";

// Android front camera that reads the face on the phone (android/.../WajahKameraView.kt).
export interface BingkaiWajah extends AnalisisWajah {
  /** Frame number: pass it to ambilFoto to get exactly this picture. */
  n: number;
  frame_w: number;
  frame_h: number;
  face_detected: boolean;
  face_count: number;
}

export interface KameraWajahRef {
  /** JPEG data URL (640 px wide, upright, not mirrored) of that frame. */
  ambilFoto(n: number): Promise<string>;
}

type Props = ViewProps & {
  ref?: React.Ref<KameraWajahRef>;
  onWajah?: (e: { nativeEvent: BingkaiWajah }) => void;
  onGagal?: (e: { nativeEvent: { pesan: string } }) => void;
};

export default requireNativeView<Props>("WajahNative");
