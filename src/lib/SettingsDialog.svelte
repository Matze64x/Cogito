<!--
	How the games behave (part of the data: the same on every synced device), the devices this one
	syncs with, importing and exporting the data file, and the app's version. Changes apply at once.
-->
<script lang="ts">
	import { setPreferences, type MistakeMode, type NotesMode, type Preferences } from '../core';
	import { attempt } from './attempt';
	import { chooseFileToSave, dataLocation, isDesktop, suggestedBackupPath } from './desktop';
	import { settings } from './settings.svelte';
	import { displayKeys } from './shortcuts.svelte';
	import Segmented from './ui/Segmented.svelte';
	import { APP_VERSION, updates } from './updates.svelte';
	import type { DesktopSync } from './sync/desktop-sync.svelte';
	import Devices from './sync/Devices.svelte';
	import type { PhoneSync } from './sync/phone-sync.svelte';
	import Modal from './ui/Modal.svelte';
	import type { Workspace } from './workspace.svelte';

	let {
		workspace,
		sync,
		busy,
		onimport,
		onexport,
		onundoimport,
		onclose,
	}: {
		workspace: Workspace;
		sync: DesktopSync | PhoneSync;
		/** The data isn't loaded (yet): no file actions */
		busy: boolean;
		/** The file actions; each closes the dialog first. They must start right in the click
		 * (browsers allow a file chooser or download only directly after one) */
		onimport: () => void;
		onexport: () => void;
		onundoimport: () => void;
		onclose: () => void;
	} = $props();
	const location = isDesktop ? dataLocation().catch(() => null) : null;
	/** Why choosing the backup file failed (shown here: a notice would be behind the dialog) */
	let failure = $state<string | null>(null);

	const MISTAKES: readonly { value: MistakeMode; label: string; note: string }[] = [
		{ value: 'off', label: 'Off', note: 'No marks while playing. A hint still finds mistakes.' },
		{ value: 'conflicts', label: 'Conflicts', note: 'Marks digits that break a rule: twice in a row, column, box or cage, or a cage over its sum.' },
		{ value: 'solution', label: 'All', note: 'Marks every digit that isn’t right, as soon as it’s entered.' },
	];
	const NOTES: readonly { value: NotesMode; label: string; note: string }[] = [
		{ value: 'manual', label: 'Manual', note: 'Notes are entirely yours. “Fill notes” writes all candidates.' },
		{ value: 'assisted', label: 'Assisted', note: 'Your notes, but placing a digit removes it from the notes of the cells it sees. “Fill notes” writes all candidates.' },
		{ value: 'automatic', label: 'Automatic', note: 'The app always shows every candidate; you strike out the ones you rule out.' },
	];

	let preferenceFailure = $state<string | null>(null);
	function setPreference(changes: Partial<Pick<Preferences, 'mistakes' | 'notes'>>) {
		preferenceFailure = null;
		void attempt(
			(text) => (preferenceFailure = text),
			() => workspace.edit(changes.mistakes ? 'Change how mistakes show' : 'Change how notes work', (d, now) => setPreferences(d, changes, now)),
		);
	}
	const prefs = $derived(workspace.data.preferences);

	async function chooseBackup() {
		failure = null;
		await attempt(
			(text) => (failure = text),
			async () => {
				const path = await chooseFileToSave('Back up to', settings.backupPath ?? (await suggestedBackupPath()));
				if (path) await workspace.setBackupPath(path);
			},
		);
	}
</script>

<Modal title="Settings" closeButton {onclose}>
	<div class="settings">
		<h3>Playing</h3>
		<span class="label-text">Show mistakes</span>
		<div class="row">
			<Segmented label="Show mistakes" disabled={busy} options={MISTAKES} bind:value={() => prefs.mistakes, (v) => setPreference({ mistakes: v })} />
		</div>
		<p class="muted note">{MISTAKES.find((m) => m.value === prefs.mistakes)?.note}</p>
		<span class="label-text">Notes</span>
		<div class="row">
			<Segmented label="Notes" disabled={busy} options={NOTES} bind:value={() => prefs.notes, (v) => setPreference({ notes: v })} />
		</div>
		<p class="muted note">{NOTES.find((n) => n.value === prefs.notes)?.note} For all synced devices.</p>
		{#if preferenceFailure}<p class="error" role="alert">{preferenceFailure}</p>{/if}
		<hr />
		<Devices {sync} />
		<hr />
		<h3>Data</h3>
		<div class="row">
			<button type="button" disabled={busy} title={displayKeys('Mod+o')} onclick={onimport}>Import</button>
			<button type="button" disabled={busy} title={displayKeys('Mod+s')} onclick={onexport}>Export</button>
			{#if workspace.canUndoImport}<button type="button" disabled={busy} onclick={onundoimport}>Undo import</button>{/if}
		</div>
		{#if workspace.fileName}<p class="muted file">Last file: <span class="name">{workspace.fileName}</span></p>{/if}
		{#if isDesktop}
			<h4>Backup file</h4>
			<div class="backup">
				{#if settings.backupPath}
					<code class="path">{settings.backupPath}</code>
					<div class="row">
						<button type="button" onclick={() => void chooseBackup()}>Change…</button>
						<button type="button" onclick={() => void workspace.setBackupPath(null)}>Turn off</button>
					</div>
				{:else}
					<div class="row"><button type="button" onclick={() => void chooseBackup()}>Choose…</button></div>
				{/if}
				{#if failure ?? workspace.backupError}<p class="error" role="alert">{failure ?? workspace.backupError}</p>{/if}
				<p class="muted">
					Updated a few seconds after each change. To restore it, import it.
				</p>
			</div>
		{/if}
		{#if location}
			{#await location then where}
				{#if where}
					<p class="muted where">
						{where.portable ? 'Data folder (portable):' : 'Data folder:'}
						<code>{where.path}</code>
					</p>
				{/if}
			{/await}
		{/if}
		<hr />
		<h3>App</h3>
		<p class="muted version">Version {APP_VERSION}</p>
		{#if updates.supported}
			<div class="row">
				{#if updates.available}
					<button type="button" class="primary" disabled={updates.busy} onclick={() => void updates.apply()}>Update</button>
					<span class="muted status">New version available.</span>
				{:else}
					<button type="button" disabled={updates.busy} onclick={() => void updates.check()}>Check for updates</button>
					{#if updates.checked !== null && !updates.busy}<span class="muted status">Up to date.</span>{/if}
				{/if}
			</div>
			{#if updates.failure}<p class="error" role="alert">{updates.failure}</p>{/if}
			<span class="label-text">Updates</span>
			<!-- (in a row: the settings' grid would stretch it over the whole width) -->
			<div class="row">
				<Segmented
					label="Updates"
					options={[
						{ value: 'auto', label: 'Automatic' },
						{ value: 'ask', label: 'Manual' },
					]}
					bind:value={() => settings.updates, (v) => void updates.setAutomatic(v === 'auto')}
				/>
			</div>
		{/if}
		<div class="buttons"><button type="button" class="primary" onclick={onclose}>Done</button></div>
	</div>
</Modal>

<style>
	.settings {
		display: grid;
		gap: 0.5rem;
	}
	.muted {
		color: var(--muted);
	}
	.muted {
		font-size: 0.85rem;
		margin: 0.5rem 0 0;
	}
	.note {
		margin: 0 0 0.5rem;
	}
	.version {
		margin: 0;
	}
	.status {
		margin: 0;
		align-self: center;
	}
	.label-text {
		color: var(--muted);
	}
	h3 {
		margin: 0;
		font-size: 1.1rem;
	}
	h4 {
		margin: 0.75rem 0 0;
		font-size: 1rem;
	}
	.file {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.backup {
		display: grid;
		gap: 0.5rem;
	}
	.row {
		display: flex;
		gap: 0.5rem;
	}
	.path,
	.where code {
		overflow-wrap: anywhere;
	}
	.error {
		color: var(--negative);
		margin: 0;
	}
	hr {
		width: 100%;
		margin: 0.75rem 0 0.25rem;
		border: none;
		border-top: 1px solid var(--border);
	}
	.where code {
		overflow-wrap: anywhere;
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		margin-top: 0.5rem;
	}
</style>
