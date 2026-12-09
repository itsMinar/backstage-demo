import {
  amazonEcsPlugin,
  isAmazonEcsServiceAvailable,
} from '@aws/amazon-ecs-plugin-for-backstage';
// Deep import of the plugin's internal tab component, the same component the
// legacy `EntityAmazonEcsServicesContent` routable extension renders. The
// package is still built for the legacy frontend system and does not export
// it from its entry point.
import { Router } from '@aws/amazon-ecs-plugin-for-backstage/dist/components/Router.esm.js';
import { compatWrapper, convertLegacyPlugin } from '@backstage/core-compat-api';
import { EntityContentBlueprint } from '@backstage/plugin-catalog-react/alpha';

// The @aws ECS plugin has no new-system "alpha" entry yet, so its entity tab
// is bridged into the new frontend system the same way migrated community
// plugins do internally: the legacy component is rendered inside
// `compatWrapper`, and `convertLegacyPlugin` registers the plugin's own API
// factory (discovery + fetch based) with the new system.
const entityAmazonEcsContent = EntityContentBlueprint.make({
  name: 'amazon-ecs',
  params: {
    path: 'amazon-ecs',
    title: 'Amazon ECS',
    filter: isAmazonEcsServiceAvailable,
    loader: async () => compatWrapper(<Router />),
  },
});

export const amazonEcsPluginCompat = convertLegacyPlugin(amazonEcsPlugin, {
  extensions: [entityAmazonEcsContent],
});
