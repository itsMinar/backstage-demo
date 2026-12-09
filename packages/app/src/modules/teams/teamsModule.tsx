import {
  PageBlueprint,
  createFrontendModule,
} from '@backstage/frontend-plugin-api';
import PeopleIcon from '@material-ui/icons/People';

const teamsPage = PageBlueprint.make({
  name: 'team-management',
  params: {
    path: '/teams/manage',
    title: 'Team Management',
    icon: <PeopleIcon />,
    loader: async () => {
      const { TeamManagementPage } = await import('./TeamsPage');
      return <TeamManagementPage />;
    },
  },
});

export const teamManagementModule = createFrontendModule({
  pluginId: 'app',
  extensions: [teamsPage],
});
