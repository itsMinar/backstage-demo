import { SidebarItem } from '@backstage/core-components';
import { coreApis, useApi } from '@backstage/frontend-plugin-api';
import ExitToAppIcon from '@material-ui/icons/ExitToApp';

export const SignOutSidebarItem = () => {
  const identityApi = useApi(coreApis.identity);

  return (
    <SidebarItem
      icon={ExitToAppIcon}
      text="Sign out"
      onClick={() => {
        // Ends the Backstage session and, for GitHub, clears the auth cookie
        // before the app returns to the sign-in page.
        identityApi.signOut();
      }}
    />
  );
};
