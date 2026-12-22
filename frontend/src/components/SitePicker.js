// components/SitePicker.js - choose one of the sites you work on.
import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Chip, HelperText, ActivityIndicator } from 'react-native-paper';
import { siteAPI, apiMessage } from '../services/api';

/**
 * Loads the person's sites (all sites for managers and admins) and shows
 * them as chips. Picks the first site by itself so a one-site worker never
 * has to choose.
 */
export default function SitePicker({ value, onChange, allSites = false }) {
  const [sites, setSites] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (allSites ? siteAPI.getAll() : siteAPI.getMine())
      .then((res) => {
        if (!alive) return;
        const list = res.data.data || [];
        setSites(list);
        if (!value && list.length) onChange(list[0]);
      })
      .catch((e) => alive && setError(apiMessage(e, 'Could not load your sites')));
    return () => {
      alive = false;
    };
    // Load once; the parent keeps the chosen site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSites]);

  if (error) return <HelperText type="error">{error}</HelperText>;
  if (!sites) return <ActivityIndicator style={styles.loading} />;
  if (!sites.length) return <HelperText type="info">You are not assigned to a site yet. Ask your manager to add you.</HelperText>;

  return (
    <View style={styles.row}>
      {sites.map((site) => (
        <Chip
          key={site.id}
          selected={value?.id === site.id}
          onPress={() => onChange(site)}
          style={styles.chip}
        >
          {site.name}
        </Chip>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { marginBottom: 4 },
  loading: { marginVertical: 12 },
});
