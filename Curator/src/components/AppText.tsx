import { forwardRef, type ComponentRef } from "react";
import { Text as RNText, type TextProps } from "react-native";
import { type } from "../theme";

/**
 * Drop-in Text that defaults to the UI face.
 * Later styles can still override fontFamily (Display / Quote).
 */
export const Text = forwardRef<ComponentRef<typeof RNText>, TextProps>(function AppText({ style, ...props }, ref) {
  return <RNText ref={ref} style={[type.ui, style]} {...props} />;
});
