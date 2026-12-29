import { useState } from 'react';

// Comms columns (Layout Name, Title, Message, Image, Key-value Pairs)
// are now embedded directly in co_data.csv, cr_data.csv, and journey_data.csv
export function useCommsData() {
  const [commsMap] = useState(() => new Map());
  const [loading] = useState(false);
  const [error] = useState(null);

  return { commsMap, loading, error };
}

