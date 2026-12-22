import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, HelperText, Paragraph, TextInput } from 'react-native-paper';
import { reportsAPI, apiMessage } from '../../services/api';
import SitePicker from '../../components/SitePicker';

const STATUS = { pending: 'Waiting for review', approved: 'Approved', rejected: 'Sent back' };

/** Daily reports for a site, newest first, with approve and send back. */
const ManagerTimelineScreen = () => {
  const [site, setSite] = useState(null);
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    if (!site) return;
    setError('');
    try {
      const res = await reportsAPI.getForSite(site.id, { limit: 30 });
      setReports(res.data.data || []);
    } catch (e) {
      setError(apiMessage(e, 'Could not load reports'));
    }
  }, [site]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (report, approve) => {
    if (!approve && reason.trim().length < 5) {
      setError('Say in a few words why the report is going back.');
      return;
    }
    setBusyId(report.id);
    setError('');
    try {
      if (approve) await reportsAPI.approve(report.id);
      else await reportsAPI.reject(report.id, reason.trim());
      setRejecting(null);
      setReason('');
      await load();
    } catch (e) {
      setError(apiMessage(e, 'Could not save that decision'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SitePicker value={site} onChange={setSite} allSites />
      {error ? <HelperText type="error" visible>{error}</HelperText> : null}
      {reports && !reports.length ? <Paragraph>No reports for this site yet.</Paragraph> : null}
      {(reports || []).map((r) => (
        <Card key={r.id} style={styles.card}>
          <Card.Title title={String(r.reportDate).slice(0, 10)} subtitle={r.supervisor?.name} right={() => <Chip compact style={styles.chip}>{STATUS[r.status] || r.status}</Chip>} />
          <Card.Content>
            <Paragraph>{r.workSummary}</Paragraph>
            {r.workersCount ? <Paragraph>Workers: {r.workersCount}</Paragraph> : null}
            {r.issuesFaced ? <Paragraph>Problems: {r.issuesFaced}</Paragraph> : null}
            {rejecting === r.id ? (
              <TextInput label="Why it is going back" value={reason} onChangeText={setReason} style={styles.input} />
            ) : null}
          </Card.Content>
          {r.status === 'pending' ? (
            <Card.Actions>
              {rejecting === r.id ? (
                <View style={styles.actions}>
                  <Button onPress={() => setRejecting(null)}>Cancel</Button>
                  <Button mode="outlined" onPress={() => decide(r, false)} loading={busyId === r.id}>Send back</Button>
                </View>
              ) : (
                <View style={styles.actions}>
                  <Button onPress={() => { setRejecting(r.id); setReason(''); }}>Send back</Button>
                  <Button mode="contained" onPress={() => decide(r, true)} loading={busyId === r.id}>Approve</Button>
                </View>
              )}
            </Card.Actions>
          ) : null}
        </Card>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  card: { borderRadius: 12, elevation: 2 },
  chip: { marginRight: 12 },
  input: { marginTop: 12 },
  actions: { flexDirection: 'row', gap: 8 },
});

export default ManagerTimelineScreen;
