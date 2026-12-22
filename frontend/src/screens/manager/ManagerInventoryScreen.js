import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { DataTable, HelperText, Paragraph } from 'react-native-paper';
import { siteDataAPI, apiMessage } from '../../services/api';
import SitePicker from '../../components/SitePicker';

/** Stock on a site: received, used and what is left. */
const ManagerInventoryScreen = () => {
  const [site, setSite] = useState(null);
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!site) return;
    setError('');
    try {
      const res = await siteDataAPI.getInventory(site.id);
      setItems(res.data.data || []);
    } catch (e) {
      setError(apiMessage(e, 'Could not load the inventory'));
    }
  }, [site]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SitePicker value={site} onChange={setSite} allSites />
      {error ? <HelperText type="error" visible>{error}</HelperText> : null}
      {items && !items.length ? <Paragraph>No materials logged on this site yet.</Paragraph> : null}
      {items && items.length ? (
        <DataTable>
          <DataTable.Header>
            <DataTable.Title>Material</DataTable.Title>
            <DataTable.Title numeric>In</DataTable.Title>
            <DataTable.Title numeric>Used</DataTable.Title>
            <DataTable.Title numeric>Left</DataTable.Title>
          </DataTable.Header>
          {items.map((i) => (
            <DataTable.Row key={i.materialId}>
              <DataTable.Cell>{i.materialName} ({i.unit})</DataTable.Cell>
              <DataTable.Cell numeric>{i.quantityReceived}</DataTable.Cell>
              <DataTable.Cell numeric>{i.quantityUsed}</DataTable.Cell>
              <DataTable.Cell numeric textStyle={i.quantityAvailable <= 0 ? styles.out : undefined}>{i.quantityAvailable}</DataTable.Cell>
            </DataTable.Row>
          ))}
        </DataTable>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16 },
  out: { color: '#b00020' },
});

export default ManagerInventoryScreen;
