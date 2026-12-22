import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Card, Paragraph, HelperText, Text } from 'react-native-paper';
import { workerAPI, apiMessage } from '../../services/api';
import { getCurrentLocation } from '../../services/location';
import SitePicker from '../../components/SitePicker';

const timeOf = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';

const WorkerAttendanceScreen = () => {
  const [site, setSite] = useState(null);
  const [today, setToday] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadToday = useCallback(async () => {
    try {
      const res = await workerAPI.getTodayAttendance();
      setToday(res.data.data);
    } catch (e) {
      setError(apiMessage(e, 'Could not load today’s attendance'));
    }
  }, []);

  useEffect(() => {
    loadToday();
  }, [loadToday]);

  const act = async (kind) => {
    setBusy(true);
    setError('');
    try {
      const location = await getCurrentLocation();
      const point = { lat: location.lat, lng: location.lng };
      if (kind === 'in') await workerAPI.checkIn(site.id, point);
      else await workerAPI.checkOut(point);
      await loadToday();
    } catch (e) {
      setError(apiMessage(e, e.message || 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const record = today?.attendance;
  const checkedIn = Boolean(today?.isCheckedIn);
  const doneForDay = Boolean(record && record.checkOutTime);

  let status = 'Not checked in today';
  if (checkedIn) status = `Checked in at ${record.siteName} since ${timeOf(record.checkInTime)}`;
  if (doneForDay) status = `Checked out of ${record.siteName} at ${timeOf(record.checkOutTime)} (${record.totalHours} hrs)`;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.card}>
        <Card.Title title="Attendance" subtitle="Your location is checked against the site boundary" />
        <Card.Content>
          {!checkedIn && !doneForDay ? <SitePicker value={site} onChange={setSite} /> : null}
          <Paragraph style={styles.status}>{status}</Paragraph>
          {error ? <HelperText type="error" visible>{error}</HelperText> : null}
          {!checkedIn && !doneForDay ? (
            <Button mode="contained" onPress={() => act('in')} loading={busy} disabled={busy || !site}>
              Check in{site ? ` at ${site.name}` : ''}
            </Button>
          ) : null}
          {checkedIn ? (
            <Button mode="contained" onPress={() => act('out')} loading={busy} disabled={busy}>
              Check out
            </Button>
          ) : null}
          {doneForDay ? <Text style={styles.note}>See you tomorrow.</Text> : null}
        </Card.Content>
      </Card>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16 },
  card: { borderRadius: 12, elevation: 2 },
  status: { marginVertical: 12 },
  note: { marginTop: 12, color: '#666' },
});

export default WorkerAttendanceScreen;
