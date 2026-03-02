/**
 * Demo Drag & Drop Plugin for DrPublish
 *
 * This plugin demonstrates how to implement drag & drop functionality
 * using the PluginAPI.DropSupport system. It serves as a development
 * guide with thorough comments explaining each step.
 *
 * ARCHITECTURE OVERVIEW:
 * 1. Plugin registers with PluginAPI using setPluginName()
 * 2. DropSupport.init() registers the plugin with the core PluginAPIDropHandler
 * 3. DropSupport.makeDroppable() makes HTML elements draggable with plugin data
 * 4. DropSupport.onDrop() handles the drop: creates embedded asset + returns HTML
 * 5. embeddedAssetFocus/Blur events handle the asset lifecycle in the editor
 *
 * DRAG & DROP FLOW (what happens under the hood):
 *   Plugin iframe                    DrPublish Core                  AH5 Editor
 *   ─────────────                    ──────────────                  ──────────
 *   1. User drags element
 *      → dragstart sets MIME data
 *                                    2. Editor detects drop
 *                                       → PluginAPIDropHandler.canHandle()
 *                                       → creates placeholder
 *                                       → sends 'handle-drop' to plugin
 *   3. onDrop handler runs
 *      → createEmbeddedObject()
 *      → addEmbeddedAsset()
 *      → returns HTML string
 *                                    4. Receives drop-response
 *                                       → replaces placeholder with HTML
 *                                                                    5. Element visible
 *                                                                       in editor
 */

// ============================================================
// STEP 1: Import PluginAPI
// ============================================================
// For plugins hosted INSIDE DrPublish (same origin), use a relative path:
import {PluginAPI} from '../../../js/shared/PluginAPI/PluginAPI-5.0.js';
// For EXTERNAL plugins (different origin), use your DrPublish instance URL:
// import {PluginAPI} from 'https://<your-drpublish-url>/js/shared/PluginAPI/PluginAPI-5.0.js';


// ============================================================
// STEP 2: Set plugin name (REQUIRED)
// ============================================================
// This must match the plugin ID used in DrPublish configuration.
// It's also used by DropSupport to identify this plugin's drops.
PluginAPI.setPluginName('demo-drag-drop');


// ============================================================
// STEP 3: Initialize editor context menu
// ============================================================
// initMenu() tells DrPublish which menu buttons to show when
// the user clicks on one of our embedded assets in the editor.
// 'deleteButton' adds the built-in delete option.
PluginAPI.Editor.initMenu(['deleteButton']);


// ============================================================
// UTILITY: Status log for debugging
// ============================================================
const statusLog = document.getElementById('status-log');

/**
 * Append a message to the status log panel.
 * Useful during development to see event flow.
 *
 * Uses textContent (not innerHTML) to prevent XSS from drop data
 * that may originate from a different origin.
 *
 * @param {string} event - Event name (highlighted)
 * @param {string} detail - Additional detail text
 * @param {string} type - 'info' | 'success' | 'error'
 */
function log(event, detail, type) {
    const time = new Date().toLocaleTimeString('de-DE', {
        hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    const typeClass = type === 'error' ? 'log-error' : type === 'success' ? 'log-success' : 'log-detail';

    const entry = document.createElement('div');
    entry.className = 'log-entry';

    const timeSpan = document.createElement('span');
    timeSpan.className = 'log-time';
    timeSpan.textContent = time;

    const eventSpan = document.createElement('span');
    eventSpan.className = 'log-event';
    eventSpan.textContent = event;

    const detailSpan = document.createElement('span');
    detailSpan.className = typeClass;
    detailSpan.textContent = ' ' + (detail || '');

    entry.appendChild(timeSpan);
    entry.appendChild(eventSpan);
    entry.appendChild(detailSpan);

    statusLog.prepend(entry);

    // Keep log manageable
    while (statusLog.children.length > 50) {
        statusLog.removeChild(statusLog.lastChild);
    }
}


// ============================================================
// STEP 4: Initialize DropSupport
// ============================================================
// DropSupport.init() does two things:
//   a) Registers this plugin with the parent PluginAPIDropHandler
//      via postMessage (so the core knows we support drag & drop)
//   b) Sets up message listeners for incoming 'handle-drop' requests
//
// The pluginId MUST match setPluginName() above.
if (PluginAPI.DropSupport) {
    await PluginAPI.DropSupport.init({
        pluginId: 'demo-drag-drop'
    });
    log('init', 'DropSupport initialized', 'success');
} else {
    log('init', 'DropSupport not available in this PluginAPI version', 'error');
}


// ============================================================
// STEP 5: Register the drop handler with onDrop()
// ============================================================
// When the user drops a draggable item into the AH5 editor:
//   1. PluginAPIDropHandler sends a 'handle-drop' message to our iframe
//   2. DropSupport calls this handler with the drop data
//   3. We create an embedded object, store asset data, and return HTML
//   4. The returned HTML replaces the drop placeholder in the editor
//
// IMPORTANT: The handler MUST return an HTML string.
// The HTML MUST include specific attributes for DrPublish to manage it:
//   - id="asset-{id}"           → links DOM element to embedded object
//   - data-internal-id="{id}"   → internal reference for PluginAPI
//   - class="dp-plugin-element dp-embedded-asset" → required for recognition
//   - contenteditable="false"   → prevents editing inside the element
//   - draggable="true"          → allows repositioning within editor
//   - data-ah5-type="{name}"    → must match plugin name for event routing

PluginAPI.DropSupport.onDrop(async function (dropData) {
    log('onDrop', 'Received drop data', 'info');

    // dropData comes from the data we set in makeDroppable().
    // It is wrapped: { data: {...actual data...} } or just the data object.
    const formData = dropData.data || dropData;

    // Validate required fields
    if (!formData.title) {
        log('onDrop', 'Missing title in drop data', 'error');
        throw new Error('Drop data missing required title field');
    }

    // --- Create embedded object ---
    // This allocates a unique ID in DrPublish's internal registry.
    // The ID is used to link the editor element with stored asset data.
    const id = await PluginAPI.createEmbeddedObject();
    log('onDrop', 'Created embedded object: ' + id, 'info');

    // --- Store asset data ---
    // addEmbeddedAsset() persists the structured data (title, content, color, type)
    // so it can be retrieved later when the user clicks the element (embeddedAssetFocus).
    const assetData = {
        title: formData.title,
        content: formData.content || '',
        color: formData.color || '#007ACC',
        type: formData.type || 'custom'
    };
    await PluginAPI.addEmbeddedAsset(id, assetData);
    log('onDrop', 'Stored asset data for: ' + assetData.title, 'info');

    // --- Build editor markup ---
    // This HTML will be inserted into the AH5 editor.
    // It's a visual placeholder - no scripts, iframes, or external resources.
    const markup = buildEditorMarkup(id, assetData);

    log('onDrop', 'Returning HTML for editor insertion', 'success');

    // Return the HTML string. PluginAPIDropHandler will:
    //   1. Replace the loading placeholder with this HTML
    //   2. Initialize context menu handlers on the new element
    return markup;
});


// ============================================================
// HELPER: Build editor markup
// ============================================================
// Generates the HTML string for the embedded asset in the editor.
// CRITICAL ATTRIBUTES (all required):
//   id="asset-{id}"                    → DOM element ID, prefixed with "asset-"
//   data-internal-id="{id}"            → raw ID for PluginAPI lookups
//   class="dp-plugin-element
//          dp-embedded-asset"          → required CSS classes for recognition
//   contenteditable="false"            → prevents text editing inside
//   draggable="true"                   → allows drag-to-reposition in editor
//   data-ah5-type="demo-drag-drop"     → MUST match plugin name

/**
 * Build the HTML markup for an embedded asset in the editor.
 *
 * @param {string} id - The embedded object ID
 * @param {Object} data - Asset data (title, content, color, type)
 * @return {string} HTML string for the editor
 */
function buildEditorMarkup(id, data) {
    const safeId = escapeHtmlAttr(id);
    const safeTitle = escapeHtml(data.title);
    const safeContent = escapeHtml(data.content || '');
    const safeColor = escapeHtmlAttr(data.color || '#007ACC');
    const typeLabel = escapeHtml(data.type || 'custom');

    return '<div' +
        ' id="asset-' + safeId + '"' +
        ' data-internal-id="' + safeId + '"' +
        ' class="dp-plugin-element dp-embedded-asset"' +
        ' contenteditable="false"' +
        ' draggable="true"' +
        ' data-ah5-type="demo-drag-drop"' +
        ' style="border-left: 4px solid ' + safeColor + '; padding: 8px 12px; margin: 4px 0; background: #f5f5f5;"' +
        '>' +
        '<div style="font-size: 11px; color: #888; text-transform: uppercase;">' + typeLabel + '</div>' +
        '<div style="font-weight: bold; color: #333;">' + safeTitle + '</div>' +
        (safeContent ? '<div style="font-size: 13px; color: #555; margin-top: 4px;">' + safeContent + '</div>' : '') +
        '</div>';
}


// ============================================================
// STEP 6: Make predefined items draggable
// ============================================================
// makeDroppable(element, dataProvider, options) sets up drag events:
//   - element: the DOM element to make draggable
//   - dataProvider: static object OR function returning data
//   - options:
//     - dragClass: CSS class added during drag (for visual feedback)
//     - dragImage: string for custom drag ghost, or HTMLElement
//     - type: drop type (used if you have multiple onDrop handlers)
//
// For predefined items, we use STATIC data objects.

const predefinedItems = [
    {
        elementId: 'drag-infobox',
        data: {
            title: 'Information',
            content: 'This is an info box with important details for the reader.',
            color: '#007ACC',
            type: 'infobox'
        },
        dragImage: 'Info Box'
    },
    {
        elementId: 'drag-quote',
        data: {
            title: '"The best way to predict the future is to create it."',
            content: '-- Peter Drucker',
            color: '#6f42c1',
            type: 'quote'
        },
        dragImage: 'Quote Block'
    },
    {
        elementId: 'drag-cta',
        data: {
            title: 'Subscribe Now!',
            content: 'Get exclusive access to premium content and early releases.',
            color: '#fd7e14',
            type: 'cta'
        },
        dragImage: 'Call to Action'
    }
];

predefinedItems.forEach(function (item) {
    const element = document.getElementById(item.elementId);
    if (!element) {
        return;
    }

    // makeDroppable with STATIC data (object, not function)
    PluginAPI.DropSupport.makeDroppable(
        element,
        item.data, // static object — same data every time
        {
            dragClass: 'dragging',
            dragImage: item.dragImage // text shown as drag ghost
        }
    );

    log('makeDroppable', 'Registered: ' + item.elementId, 'info');
});


// ============================================================
// STEP 7: Make custom preview draggable (dynamic data)
// ============================================================
// For the custom content builder, we use a FUNCTION as dataProvider.
// The function is called at dragstart time, so it reads the current
// form values dynamically.

const customPreview = document.getElementById('custom-preview');
const customTitle = document.getElementById('custom-title');
const customContent = document.getElementById('custom-content');
const customColor = document.getElementById('custom-color');
const previewTitleText = document.getElementById('preview-title-text');
const previewContentText = document.getElementById('preview-content-text');

/**
 * Get current form data for the custom content builder.
 * Called at drag-start time to capture live form values.
 * @return {Object} Form data for the drop handler
 */
function getCustomFormData() {
    return {
        title: customTitle.value.trim(),
        content: customContent.value.trim(),
        color: customColor.value,
        type: 'custom'
    };
}

/**
 * Update the live preview card and its draggable state
 * whenever form inputs change.
 */
function updateCustomPreview() {
    const title = customTitle.value.trim();
    const content = customContent.value.trim();
    const color = customColor.value;

    // Update preview text
    previewTitleText.textContent = title || 'Fill in the form above';
    previewContentText.textContent = content ? (content.length > 60 ? content.substring(0, 60) + '...' : content) : '';

    // Update accent color on the preview icon
    const icon = customPreview.querySelector('.custom-preview-icon');
    if (icon) {
        icon.style.borderColor = color;
        icon.querySelector('i').style.color = color;
    }

    // Enable/disable dragging based on form validity
    const isValid = title.length > 0;

    if (isValid) {
        customPreview.setAttribute('draggable', 'true');
        customPreview.classList.remove('disabled');

        // Re-register makeDroppable with current data function
        // makeDroppable with FUNCTION — data read at dragstart
        if (PluginAPI.DropSupport && PluginAPI.DropSupport.initialized) {
            PluginAPI.DropSupport.makeDroppable(
                customPreview,
                getCustomFormData, // function, not static object
                {
                    dragClass: 'dragging',
                    dragImage: 'Custom: ' + title
                }
            );
        }
    } else {
        customPreview.setAttribute('draggable', 'false');
        customPreview.classList.add('disabled');
    }
}

// Listen for input changes on form fields
customTitle.addEventListener('input', updateCustomPreview);
customContent.addEventListener('input', updateCustomPreview);
customColor.addEventListener('change', updateCustomPreview);

// Initialize preview state
updateCustomPreview();


// ============================================================
// STEP 8: Click-based insertion (fallback)
// ============================================================
// Not all users prefer drag & drop. The Insert button provides
// a click-based alternative that inserts at the current cursor
// position in the editor.

document.getElementById('custom-form').addEventListener('submit', async function (e) {
    e.preventDefault();

    const data = getCustomFormData();
    if (!data.title) {
        return;
    }

    log('insert', 'Click-based insert: ' + data.title, 'info');

    // Same flow as onDrop, but we also call editorInsertElement()
    // because there's no PluginAPIDropHandler managing insertion.
    const id = await PluginAPI.createEmbeddedObject();
    await PluginAPI.addEmbeddedAsset(id, data);
    const markup = buildEditorMarkup(id, data);
    await PluginAPI.editorInsertElement(id, markup);

    log('insert', 'Inserted at cursor position: ' + id, 'success');
    clearCustomForm();
});

document.getElementById('clearButton').addEventListener('click', clearCustomForm);

function clearCustomForm() {
    customTitle.value = '';
    customContent.value = '';
    customColor.selectedIndex = 0;
    updateCustomPreview();
}


// ============================================================
// STEP 9: Embedded asset lifecycle — Focus & Blur
// ============================================================
// When the user clicks on an embedded asset in the editor that
// belongs to this plugin, DrPublish fires 'embeddedAssetFocus'.
// When focus moves away, it fires 'embeddedAssetBlur'.
//
// Use these events to show an edit panel and populate it with
// the stored asset data.

let currentAssetId = null;

PluginAPI.on('embeddedAssetFocus', async function (event) {
    // event.id is the DOM element ID, e.g. "asset-abc123"
    // Strip the "asset-" prefix to get the internal ID
    currentAssetId = event.id.replace('asset-', '');
    document.body.dataset.currentAsset = event.id;

    log('focus', 'Asset focused: ' + currentAssetId, 'info');

    // Retrieve the stored asset data
    // The data comes from what we passed to addEmbeddedAsset()
    let assetData;

    // event.data or event.options may contain the data directly
    if (event.data && event.data.options) {
        assetData = event.data.options;
    } else if (event.options) {
        assetData = event.options;
    } else {
        // Fallback: fetch from PluginAPI
        try {
            const fullData = await PluginAPI.getAssetData(currentAssetId);
            assetData = fullData.options || fullData;
        } catch (err) {
            log('focus', 'Could not retrieve asset data: ' + err.message, 'error');
            return;
        }
    }

    // Populate the edit form
    document.getElementById('edit-title').value = assetData.title || '';
    document.getElementById('edit-content').value = assetData.content || '';
    document.getElementById('edit-color').value = assetData.color || '#007ACC';
});


PluginAPI.on('embeddedAssetBlur', function () {
    log('blur', 'Asset blurred: ' + currentAssetId, 'info');
    currentAssetId = null;
    delete document.body.dataset.currentAsset;
});


// ============================================================
// STEP 10: Update embedded asset
// ============================================================
// When the user modifies fields in the edit panel and clicks Update:
//   1. updateEmbeddedAsset() persists the new data
//   2. editorElementSetByid() updates the visual HTML in the editor

document.getElementById('updateButton').addEventListener('click', async function () {
    if (!currentAssetId) {
        return;
    }

    const updatedData = {
        title: document.getElementById('edit-title').value.trim(),
        content: document.getElementById('edit-content').value.trim(),
        color: document.getElementById('edit-color').value,
        type: 'custom' // preserve type
    };

    log('update', 'Updating asset: ' + currentAssetId, 'info');

    // Update stored data
    await PluginAPI.updateEmbeddedAsset(currentAssetId, updatedData);

    // Update visual representation in editor
    // editorElementSetByid replaces the INNER HTML of the element
    const safeTitle = escapeHtml(updatedData.title);
    const safeContent = escapeHtml(updatedData.content);
    const innerMarkup =
        '<div style="font-size: 11px; color: #888; text-transform: uppercase;">' + escapeHtml(updatedData.type) + '</div>' +
        '<div style="font-weight: bold; color: #333;">' + safeTitle + '</div>' +
        (safeContent ? '<div style="font-size: 13px; color: #555; margin-top: 4px;">' + safeContent + '</div>' : '');

    await PluginAPI.editorElementSetByid('asset-' + currentAssetId, innerMarkup);

    // Also update the border color via style
    // Note: editorElementSetByid only sets innerHTML, so the outer style remains.
    // For full style updates, you'd need to use editor DOM manipulation.

    log('update', 'Asset updated successfully', 'success');
});


// ============================================================
// STEP 11: Delete embedded asset
// ============================================================
// deleteElementById() removes the element from the editor AND
// cleans up the associated embedded asset data.

document.getElementById('deleteButton').addEventListener('click', function () {
    if (!currentAssetId) {
        return;
    }

    log('delete', 'Deleting asset: ' + currentAssetId, 'info');

    // This removes the element from the editor
    PluginAPI.Editor.deleteElementById('asset-' + currentAssetId);

    // Clean up local state
    currentAssetId = null;
    delete document.body.dataset.currentAsset;

    log('delete', 'Asset deleted', 'success');
});


// ============================================================
// UTILITY: HTML escaping
// ============================================================

function escapeHtml(str) {
    if (!str) {
        return '';
    }
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function escapeHtmlAttr(str) {
    if (!str) {
        return '';
    }
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
