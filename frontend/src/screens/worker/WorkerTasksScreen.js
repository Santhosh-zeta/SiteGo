import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, HelperText, Paragraph, Text } from 'react-native-paper';
import { tasksAPI, apiMessage } from '../../services/api';

const LABEL = { pending: 'To do', in_progress: 'In progress', completed: 'Done', cancelled: 'Cancelled' };
const NEXT = {
  pending: { status: 'in_progress', label: 'Start' },
  in_progress: { status: 'completed', label: 'Mark done' },
};

const dueText = (date) => {
  if (!date) return null;
  const d = new Date(date);
  return `Due ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
};

const WorkerTasksScreen = () => {
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await tasksAPI.getMine();
      setTasks(res.data.data);
    } catch (e) {
      setError(apiMessage(e, 'Could not load your tasks'));
      setTasks((t) => t || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const move = async (task) => {
    setBusyId(task.id);
    try {
      const res = await tasksAPI.setStatus(task.id, NEXT[task.status].status);
      setTasks((list) => list.map((t) => (t.id === task.id ? res.data.data : t)));
    } catch (e) {
      setError(apiMessage(e, 'Could not update the task'));
    } finally {
      setBusyId(null);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={styles.container}>
      {error ? <HelperText type="error" visible>{error}</HelperText> : null}
      <FlatList
        data={tasks || []}
        keyExtractor={(t) => String(t.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        ListEmptyComponent={
          tasks ? <Paragraph style={styles.empty}>No tasks for you right now.</Paragraph> : <Paragraph style={styles.empty}>Loading…</Paragraph>
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <Card.Title title={item.title} subtitle={[item.siteName, dueText(item.dueDate)].filter(Boolean).join(' · ')} />
            <Card.Content>
              {item.description ? <Paragraph>{item.description}</Paragraph> : null}
              <View style={styles.row}>
                <Chip compact>{LABEL[item.status]}</Chip>
                {item.priority === 'high' ? <Text style={styles.high}>High priority</Text> : null}
              </View>
            </Card.Content>
            {NEXT[item.status] ? (
              <Card.Actions>
                <Button mode="contained" onPress={() => move(item)} loading={busyId === item.id} disabled={busyId === item.id}>
                  {NEXT[item.status].label}
                </Button>
              </Card.Actions>
            ) : null}
          </Card>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  card: { borderRadius: 12, elevation: 2, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  high: { color: '#b00020' },
  empty: { textAlign: 'center', marginTop: 32, color: '#666' },
});

export default WorkerTasksScreen;
