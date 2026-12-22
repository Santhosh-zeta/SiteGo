// src/screens/supervisor/SupervisorReportsScreen.js
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Card, Chip, HelperText, List, Paragraph, TextInput } from 'react-native-paper';
import { reportsAPI, apiMessage } from '../../services/api';
import SitePicker from '../../components/SitePicker';

const todayIso = () => new Date().toISOString().slice(0, 10);
const STATUS = { pending: 'Waiting for review', approved: 'Approved', rejected: 'Sent back' };

const SupervisorReportsScreen = () => {
  const [site, setSite] = useState(null);
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState('');
  const [workersCount, setWorkersCount] = useState('');
  const [issuesFaced, setIssuesFaced] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState([]);

  const loadRecent = useCallback(async () => {
    if (!site) return;
    try {
      const res = await reportsAPI.getForSite(site.id, { limit: 7 });
      setRecent(res.data.data || []);
    } catch {
      setRecent([]);
    }
  }, [site]);

  useEffect(() => {
    loadRecent();
  }, [loadRecent]);

  const handleSubmit = async () => {
    setErrorMsg('');
    setSuccess('');
    if (summary.trim().length < 10) {
      setErrorMsg('Write at least 10 characters about the work done today.');
      return;
    }
    if (workersCount && !/^\d+$/.test(workersCount)) {
      setErrorMsg('Workers must be a whole number.');
      return;
    }
    setLoading(true);
    try {
      await reportsAPI.submitDaily({
        siteId: site.id,
        reportDate: todayIso(),
        workSummary: summary.trim(),
        ...(category.trim() ? { workCategory: category.trim() } : {}),
        ...(workersCount ? { workersCount: Number(workersCount) } : {}),
        ...(issuesFaced.trim() ? { issuesFaced: issuesFaced.trim() } : {}),
      });
      setSuccess(`Today's report for ${site.name} was sent for review.`);
      setSummary('');
      setCategory('');
      setWorkersCount('');
      setIssuesFaced('');
      loadRecent();
    } catch (e) {
      setErrorMsg(apiMessage(e, 'Failed to submit report.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.card}>
        <Card.Title title="Daily work report" subtitle={`For ${todayIso()}`} />
        <Card.Content>
          <SitePicker value={site} onChange={setSite} />
          <TextInput label="Work done today" value={summary} onChangeText={setSummary} multiline style={styles.input} />
          <TextInput label="Category (e.g. concrete, electrical)" value={category} onChangeText={setCategory} style={styles.input} />
          <TextInput label="Number of workers" value={workersCount} onChangeText={setWorkersCount} keyboardType="numeric" style={styles.input} />
          <TextInput label="Problems faced (optional)" value={issuesFaced} onChangeText={setIssuesFaced} multiline style={styles.input} />
          {errorMsg ? <HelperText type="error" visible>{errorMsg}</HelperText> : null}
          {success ? <Paragraph style={styles.success}>{success}</Paragraph> : null}
          <Button mode="contained" onPress={handleSubmit} loading={loading} disabled={loading || !site} style={styles.button}>
            Submit report
          </Button>
        </Card.Content>
      </Card>

      {recent.length ? (
        <Card style={styles.card}>
          <Card.Title title="Recent reports" />
          {recent.map((r) => (
            <List.Item
              key={r.id}
              title={String(r.reportDate).slice(0, 10)}
              description={r.workSummary}
              right={() => <Chip compact style={styles.chip}>{STATUS[r.status] || r.status}</Chip>}
            />
          ))}
        </Card>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  card: { borderRadius: 12, elevation: 2 },
  input: { marginBottom: 12 },
  button: { marginTop: 8 },
  success: { marginTop: 8, color: 'green' },
  chip: { alignSelf: 'center' },
});

export default SupervisorReportsScreen;
