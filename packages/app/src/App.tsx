import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import { amazonEcsPluginCompat } from './modules/amazon-ecs';
import { navModule } from './modules/nav';
import { homeModule } from './modules/home';
import { authModule } from './modules/auth';
import jiraDashboardPlugin from '@axis-backstage/plugin-jira-dashboard/alpha';
import rbacPlugin from '@backstage-community/plugin-rbac';
import { teamManagementModule } from './modules/teams';

export default createApp({
  features: [
    catalogPlugin,
    navModule,
    homeModule,
    authModule,
    jiraDashboardPlugin,
    rbacPlugin,
    teamManagementModule,
    amazonEcsPluginCompat,
  ],
});
