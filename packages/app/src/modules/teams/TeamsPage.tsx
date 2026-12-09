import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import {
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  Grid,
  List,
  ListItem,
  ListItemText,
  Paper,
  TextField,
  Typography,
} from '@material-ui/core';
import { useCallback, useEffect, useMemo, useState } from 'react';

type ManagedUser = {
  name: string;
  namespace: string;
  displayName: string;
  email?: string;
};

type ManagedTeam = {
  name: string;
  description: string;
  members: string[];
};

type TeamData = {
  users: ManagedUser[];
  teams: ManagedTeam[];
};

function userRef(user: ManagedUser) {
  return `user:${user.namespace}/${user.name}`.toLowerCase();
}

async function responseJson(response: Response) {
  const body = await response.text();
  if (!response.ok) {
    let message = body || response.statusText;
    try {
      const errorBody = JSON.parse(body);
      message = errorBody?.error?.message ?? message;
    } catch {
      message = body || response.statusText;
    }
    throw new Error(`Team request failed (${response.status}): ${message}`);
  }
  return body ? JSON.parse(body) : undefined;
}

export function TeamManagementPage() {
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const [data, setData] = useState<TeamData>();
  const [selectedTeam, setSelectedTeam] = useState<string>();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();

  const apiUrl = useCallback(async () => {
    const baseUrl = await discoveryApi.getBaseUrl('catalog');
    return `${baseUrl.replace(/\/$/, '')}/teams`;
  }, [discoveryApi]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const response = await fetchApi.fetch(await apiUrl());
      setData((await responseJson(response)) as TeamData);
    } finally {
      setLoading(false);
    }
  }, [apiUrl, fetchApi]);

  useEffect(() => {
    void refresh().catch(loadError => {
      setAccessDenied(
        loadError instanceof Error && loadError.message.includes('(403)'),
      );
      setError(
        loadError instanceof Error ? loadError.message : 'Unable to load teams',
      );
    });
  }, [refresh]);

  const selectedMembers = useMemo(() => new Set(members), [members]);

  const beginCreate = () => {
    setSelectedTeam(undefined);
    setName('');
    setDescription('');
    setMembers([]);
    setConfirmDelete(false);
    setMessage(undefined);
    setError(undefined);
  };

  const selectTeam = (team: ManagedTeam) => {
    setSelectedTeam(team.name);
    setName(team.name);
    setDescription(team.description);
    setMembers(team.members);
    setConfirmDelete(false);
    setMessage(undefined);
    setError(undefined);
  };

  const toggleMember = (ref: string) => {
    setMembers(current =>
      current.includes(ref)
        ? current.filter(member => member !== ref)
        : [...current, ref],
    );
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(undefined);
    setMessage(undefined);
    try {
      const base = await apiUrl();
      const isEditing = Boolean(selectedTeam);
      const url = isEditing
        ? `${base}/${encodeURIComponent(selectedTeam!)}`
        : base;
      const response = await fetchApi.fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, members }),
      });
      await responseJson(response);
      await refresh();
      setSelectedTeam(name.trim().toLowerCase());
      setMessage(isEditing ? 'Team updated.' : 'Team created.');
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'Unable to save team',
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteTeam = async () => {
    if (!selectedTeam) {
      return;
    }
    setSaving(true);
    setError(undefined);
    setMessage(undefined);
    try {
      const response = await fetchApi.fetch(
        `${await apiUrl()}/${encodeURIComponent(selectedTeam)}`,
        { method: 'DELETE' },
      );
      await responseJson(response);
      beginCreate();
      await refresh();
      setMessage('Team deleted.');
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Unable to delete team',
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return <CircularProgress aria-label="Loading teams" />;
  }

  if (accessDenied) {
    return (
      <div style={{ padding: 24 }}>
        <Typography variant="h4" gutterBottom>
          Team Management
        </Typography>
        <Typography color="error" role="alert">
          You do not have permission to manage teams. Sign in with an
          administrator account.
        </Typography>
      </div>
    );
  }

  return (
    <div style={{ padding: 24 }}>
      <Typography variant="h4" gutterBottom>
        Team Management
      </Typography>
      <Typography color="textSecondary" paragraph>
        Manage catalog teams and their members. Only the configured team
        administrator can make changes.
      </Typography>
      {error && (
        <Typography color="error" role="alert" paragraph>
          {error}
        </Typography>
      )}
      {message && (
        <Typography color="primary" role="status" paragraph>
          {message}
        </Typography>
      )}
      <Grid container spacing={3}>
        <Grid item xs={12} md={4}>
          <Paper>
            <div style={{ padding: 16 }}>
              <Button color="primary" variant="contained" onClick={beginCreate}>
                Create team
              </Button>
            </div>
            <List aria-label="Teams">
              {(data?.teams ?? []).map(team => (
                <ListItem
                  button
                  key={team.name}
                  selected={selectedTeam === team.name}
                  onClick={() => selectTeam(team)}
                >
                  <ListItemText
                    primary={team.name}
                    secondary={`${team.members.length} member${
                      team.members.length === 1 ? '' : 's'
                    }`}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>
        </Grid>
        <Grid item xs={12} md={8}>
          <Paper style={{ padding: 24 }}>
            <form onSubmit={event => void save(event)}>
              <Typography variant="h6" gutterBottom>
                {selectedTeam ? `Edit ${selectedTeam}` : 'New team'}
              </Typography>
              <TextField
                label="Team name"
                value={name}
                onChange={event => setName(event.target.value)}
                disabled={Boolean(selectedTeam)}
                required
                fullWidth
                margin="normal"
                helperText="Use lowercase letters, numbers, and hyphens."
              />
              <TextField
                label="Description"
                value={description}
                onChange={event => setDescription(event.target.value)}
                fullWidth
                margin="normal"
                inputProps={{ maxLength: 300 }}
              />
              <Typography variant="subtitle1" style={{ marginTop: 16 }}>
                Members
              </Typography>
              <div>
                {(data?.users ?? []).map(user => {
                  const ref = userRef(user);
                  return (
                    <FormControlLabel
                      key={ref}
                      control={
                        <Checkbox
                          checked={selectedMembers.has(ref)}
                          onChange={() => toggleMember(ref)}
                          color="primary"
                        />
                      }
                      label={`${user.displayName} (${ref})`}
                    />
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
                <Button
                  color="primary"
                  variant="contained"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? 'Saving…' : 'Save team'}
                </Button>
                {selectedTeam &&
                  !['guests', 'developers'].includes(selectedTeam) &&
                  (confirmDelete ? (
                    <>
                      <Button
                        color="secondary"
                        onClick={() => void deleteTeam()}
                        disabled={saving}
                      >
                        Confirm delete
                      </Button>
                      <Button onClick={() => setConfirmDelete(false)}>
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button
                      color="secondary"
                      onClick={() => setConfirmDelete(true)}
                      disabled={saving}
                    >
                      Delete team
                    </Button>
                  ))}
              </div>
            </form>
          </Paper>
        </Grid>
      </Grid>
    </div>
  );
}
