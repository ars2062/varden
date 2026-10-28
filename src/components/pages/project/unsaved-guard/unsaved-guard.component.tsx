import { Button, Group, Modal, Text } from '@mantine/core';
import { isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router';

import { quitApp, setUnsaved } from '@/api';
import { useCollectionRoute, useDrafts } from '@/hooks';
import { collectionPrefix } from '@/utils';

/**
 * Asks before discarding drafts: when navigating away from the project, closing the window, or
 * quitting (Cmd+Q, via the core's exit guard). Switching views inside the project is never blocked.
 */
export const UnsavedGuard = () => {
  const { changes } = useDrafts();
  const route = useCollectionRoute();
  const prefix = collectionPrefix(route.connectionId, route.collection);
  const hasDrafts = changes.length > 0;
  const blocker = useBlocker(
    ({ nextLocation }) =>
      hasDrafts && !nextLocation.pathname.startsWith(prefix),
  );
  const [isClosing, setIsClosing] = useState(false);
  const hasDraftsRef = useRef(hasDrafts);

  useEffect(() => {
    hasDraftsRef.current = hasDrafts;
    if (isTauri()) setUnsaved(hasDrafts);
  }, [hasDrafts]);

  useEffect(() => {
    if (!isTauri()) return;
    const unlisten = listen('quit-requested', () => setIsClosing(true));
    return () => {
      setUnsaved(false);
      unlisten.then((stop) => stop());
    };
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    const unlisten = getCurrentWindow().onCloseRequested((event) => {
      if (!hasDraftsRef.current) return;
      event.preventDefault();
      setIsClosing(true);
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const isOpen = blocker.state === 'blocked' || isClosing;

  const stay = () => {
    if (blocker.state === 'blocked') blocker.reset();
    setIsClosing(false);
  };

  const discard = () => {
    if (isClosing) quitApp();
    else if (blocker.state === 'blocked') blocker.proceed();
  };

  return (
    <Modal
      opened={isOpen}
      onClose={stay}
      title="Discard unsaved changes?"
      centered
    >
      <Text size="sm" mb="lg">
        You have {changes.length} change{changes.length === 1 ? '' : 's'} that
        haven't been applied to GitLab.{' '}
        {isClosing ? 'Closing Varden' : 'Leaving this project'} discards them.
      </Text>
      <Group justify="flex-end">
        <Button variant="default" onClick={stay}>
          Keep editing
        </Button>
        <Button color="red" onClick={discard}>
          Discard and {isClosing ? 'quit' : 'leave'}
        </Button>
      </Group>
    </Modal>
  );
};
