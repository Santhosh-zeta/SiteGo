import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Card, HelperText, Paragraph, Text } from 'react-native-paper';
import { siteAPI, siteDataAPI, reportsAPI, apiMessage } from '../../services/api';

/** One card per site: who is on site today, open issues, reports waiting. */
const ManagerDashboardScreen = () => {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const sites = (await siteAPI.getAll()).data.data || [];
      const details = await Promise.all(
        sites.map(async (site) => {
          const [att, issues, reports] = await Promise.all([
            siteAPI.getAttendance(site.id),
            siteDataAPI.getIssues(site.id),
            reportsAPI.getForSite(site.id, { status: 'pending', limit: 100 }),
          ]);
          return {
            site,
            present: att.data.data.summary.present,
            team: att.data.data.summary.total,
            openIssues: (issues.data.data || []).filter((i) => i.status === 'open' || i.status === 'in_progress').length,
            waitingReports: reports.data.meta?.total ?? (reports.data.data || []).length,
          };
        })
      );
      setRows(details);
    } catch (e) {
      setError(apiMessage(e, 'Could not load your sites'));
      setRows((r) => r || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <Text variant="headlineSmall">All sites today</Text>
      {error ? <HelperText type="error" visible>{error}</HelperText> : null}
      {rows && !rows.length ? <Paragraph>No sites yet.</Paragraph> : null}
      {(rows || []).map(({ site, present, team, openIssues, waitingReports }) => (
        <Card key={site.id} style={styles.card}>
          <Card.Title title={site.name} subtitle={site.address} />
          <Card.Content>
            <View style={styles.row}>
              <View style={styles.cell}>
                <Text variant="headlineMedium">{present}/{team}</Text>
                <Paragraph>on site</Paragraph>
              </View>
              <View style={styles.cell}>
                <Text variant="headlineMedium">{openIssues}</Text>
                <Paragraph>open issues</Paragraph>
              </View>
              <View style={styles.cell}>
                <Text variant="headlineMedium">{waitingReports}</Text>
                <Paragraph>reports to review</Paragraph>
              </View>
            </View>
          </Card.Content>
        </Card>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  card: { borderRadius: 12, elevation: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  cell: { alignItems: 'center', flex: 1 },
});

export default ManagerDashboardScreen;
