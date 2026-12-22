import React, { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet } from 'react-native';
import { HelperText, List, Paragraph } from 'react-native-paper';
import { documentsAPI, apiMessage } from '../../services/api';
import SitePicker from '../../components/SitePicker';

const size = (bytes) => (bytes ? `${Math.max(1, Math.round(bytes / 1024))} KB` : '');

/** Drawings, agreements, permits and other files kept for a site. */
const ManagerDocumentsScreen = () => {
  const [site, setSite] = useState(null);
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!site) return;
    setError('');
    try {
      const res = await documentsAPI.getForSite(site.id);
      setDocs(res.data.data || []);
    } catch (e) {
      setError(apiMessage(e, 'Could not load documents'));
    }
  }, [site]);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (doc) => {
    setError('');
    try {
      const res = await documentsAPI.getDownloadUrl(doc.id);
      await Linking.openURL(res.data.data.downloadUrl);
    } catch (e) {
      setError(apiMessage(e, 'Could not open that file'));
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SitePicker value={site} onChange={setSite} allSites />
      {error ? <HelperText type="error" visible>{error}</HelperText> : null}
      {docs && !docs.length ? <Paragraph>No documents for this site yet.</Paragraph> : null}
      {(docs || []).map((d) => (
        <List.Item
          key={d.id}
          title={`${d.title}${d.version > 1 ? ` (v${d.version})` : ''}`}
          description={[d.category, size(d.fileSize), d.uploadedByName].filter(Boolean).join(' · ')}
          left={(props) => <List.Icon {...props} icon="file-document-outline" />}
          onPress={() => open(d)}
        />
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16 },
});

export default ManagerDocumentsScreen;
