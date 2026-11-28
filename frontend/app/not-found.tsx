import NextLink from "next/link";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Link } from "@astryxdesign/core/Link";
import { VStack } from "@astryxdesign/core/Layout";

export default function NotFound() {
  return (
    <VStack gap={3}>
      <Heading level={1}>Page not found</Heading>
      <Text color="secondary">That address is not part of InnSync.</Text>
      <Link as={NextLink} href="/">Back to the dashboard</Link>
    </VStack>
  );
}
