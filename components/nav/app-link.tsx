import NextLink from "next/link";
import type { ComponentProps } from "react";
import { LinkProgress } from "./nav-progress";

/** `next/link` that shows the progress bar when the navigation isn't instant. */
export default function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <NextLink {...props}>
      {children}
      <LinkProgress />
    </NextLink>
  );
}
