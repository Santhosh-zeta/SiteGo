// src/screens/supervisor/SupervisorDashboardScreen.js
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, HelperText, Paragraph, Text, TextInput } from 'react-native-paper';
import { useAuth } from '../../contexts/AuthContext';
import { siteAPI, siteDataAPI, tasksAPI, apiMessage } from '../../services/api';
import SitePicker from '../../components/SitePicker';

const todayIso = () => new Date().toISOString().slice(0, 10);

const Stat = ({ label, value }) => (
  <Card style={styles.stat}>
    <Card.Content>
      <Text variant="headlineLarge">{value}</Text>
      <Paragraph>{label}</Paragraph>
    </Card.Content>
  </Card>
);

const SupervisorDashboardScreen = () => {
  const { user } = useAuth();
  const [site, setSite] = useState(null);
  const [summary, setSummary] = useState(null);
  const [people, setPeople] = useState([]);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Task form
  const [assignee, setAssignee] = useState(null);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [taskMsg, setTaskMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!site) return;
    setError('');
    try {
      const [att, issues, logs, quality, tasks] = await Promise.all([
        siteAPI.getAttendance(site.id),
        siteDataAPI.getIssues(site.id),
        siteDataAPI.getMaterialLogs(site.id, { startDate: todayIso(), limit: 100 }),
        siteDataAPI.getQualityStats(site.id),
        tasksAPI.getForSite(site.id),
      ]);
      const issueList = issues.data.data || [];
      setSummary({
        present: att.data.data.summary.present,
        team: att.data.data.summary.total,
        materialsToday: logs.data.meta?.total ?? (logs.data.data || []).length,
        openIssues: issueList.filter((i) => i.status === 'open' || i.status === 'in_progress').length,
        qualityChecks: quality.data.data.recentChecks,
        openTasks: (tasks.data.data || []).filter((t) => t.status === 'pending' || t.status === 'in_progress').length,
      });
      setPeople(att.data.data.attendance.filter((p) => p.role === 'worker'));
    } catch (e) {
      setError(apiMessage(e, 'Could not load the site overview'));
    }
  }, [site]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const giveTask = async () => {
    setTaskMsg('');
    if (!assignee || title.trim().length < 5) {
      setTaskMsg('Pick a worker and write a task of at least 5 characters.');
      return;
    }
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      setTaskMsg('Write the due date as YYYY-MM-DD, or leave it empty.');
      return;
    }
    setSaving(true);
    try {
      await tasksAPI.create({ siteId: site.id, assignedTo: assignee.userId, title: title.trim(), ...(dueDate ? { dueDate } : {}) });
      setTaskMsg(`Task sent to ${assignee.name}.`);
      setTitle('');
      setDueDate('');
      load();
    } catch (e) {
      setTaskMsg(apiMessage(e, 'Could not create the task'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <Text variant="headlineSmall">Site overview</Text>
      <Paragraph>Supervisor: {user?.name}</Paragraph>
      <SitePicker value={site} onChange={setSite} />
      {error ? <HelperText type="error" visible>{error}</HelperText> : null}

      {summary ? (
        <View style={styles.grid}>
          <Stat label={`On site now (team of ${summary.team})`} value={summary.present} />
          <Stat label="Material scans today" value={summary.materialsToday} />
          <Stat label="Open issues" value={summary.openIssues} />
          <Stat label="Open tasks" value={summary.openTasks} />
          <Stat label="AI quality checks" value={summary.qualityChecks} />
        </View>
      ) : null}

      {site ? (
        <Card style={styles.card}>
          <Card.Title title="Give a task" />
          <Card.Content>
            <View style={styles.row}>
              {people.map((p) => (
                <Chip key={p.userId} selected={assignee?.userId === p.userId} onPress={() => setAssignee(p)}>
                  {p.name}
                </Chip>
              ))}
              {!people.length ? <Paragraph>No workers on this site yet.</Paragraph> : null}
            </View>
            <TextInput label="What needs doing" value={title} onChangeText={setTitle} style={styles.input} />
            <TextInput label="Due date (YYYY-MM-DD, optional)" value={dueDate} onChangeText={setDueDate} style={styles.input} />
            {taskMsg ? <HelperText type="info" visible>{taskMsg}</HelperText> : null}
            <Button mode="contained" onPress={giveTask} loading={saving} disabled={saving}>
              Send task
            </Button>
          </Card.Content>
        </Card>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { flexGrow: 1, flexBasis: '45%', borderRadius: 12, elevation: 2 },
  card: { borderRadius: 12, elevation: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  input: { marginBottom: 12 },
});

export default SupervisorDashboardScreen;
