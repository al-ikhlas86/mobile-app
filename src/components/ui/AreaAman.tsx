import React, { useMemo } from "react";
import { View } from "react-native";
import { SafeAreaInsetsContext, initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";

// Android draws the system navigation buttons over the app (edge to edge). Pushed screens have no bottom bar of their own, so they all stop above
// those buttons here, in one place. Screens inside must not add the same space again, hence the bottom inset of 0 they receive.
export function DiAtasTombolSistem({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const sisa = useMemo(() => ({ ...insets, bottom: 0 }), [insets]);
  return (
    <View className="flex-1 bg-background" style={{ paddingBottom: insets.bottom }}>
      <SafeAreaInsetsContext.Provider value={sisa}>
        <View className="flex-1">{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

// A React Native <Modal> is a window of its own that reaches the bottom edge, so its sheets need the real height of the system buttons.
export const tinggiTombolSistem = () => initialWindowMetrics?.insets.bottom ?? 0;
