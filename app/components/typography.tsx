import { colorScheme, split, Text } from "nsh";
import type { StyleProp, TextProps, TextStyle } from "nsh/types";
import { colors } from "../styles/colors";
import {
  type FontFamilyName,
  type FontWeightName,
  fontFamilies,
  fontWeights,
  type TypographyColorName,
  type TypographyVariantName,
  typographyVariants,
} from "../styles/typography";

/** Typography component properties. */
export type TypographyProps = Omit<TextProps, "style"> & {
  /** Semantic text style; defaults to body copy. */
  variant?: TypographyVariantName;
  /** Semantic color overriding the variant's default. */
  color?: TypographyColorName;
  /** Controller or monospace font family. */
  family?: FontFamilyName;
  /** Font weight overriding the variant's default. */
  weight?: FontWeightName;
  /** Native text styles, applied after all typography props. */
  style?: StyleProp<TextStyle>;
};

/** Default native text renderer using Polyglot's semantic type styles. */
export const Typography = (props: TypographyProps) => {
  const [typography, rest] = split(props, [
    "variant",
    "color",
    "family",
    "weight",
    "style",
  ]);

  return (
    <Text
      {...rest}
      allowFontScaling={rest.allowFontScaling ?? false}
      style={[
        typographyVariants[typography.variant ?? "body"].style,
        {
          color:
            colors[colorScheme()][
              typography.color ??
                typographyVariants[typography.variant ?? "body"].color
            ],
        },
        typography.family && { fontFamily: fontFamilies[typography.family] },
        typography.weight && { fontWeight: fontWeights[typography.weight] },
        typography.style,
      ]}
    >
      {props.children}
    </Text>
  );
};
