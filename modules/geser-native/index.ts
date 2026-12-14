import { requireNativeView } from "expo";
import type { ViewProps } from "react-native";

// Android view that keeps the tab pager from stealing sideways drags (android/.../GeserNativeModule.kt).
export default requireNativeView<ViewProps>("GeserNative");
