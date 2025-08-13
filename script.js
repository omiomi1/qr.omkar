/**
 * README for qrGPT - AI QR Code Generator
 *
 * This is a modern, responsive static web application built with HTML, Tailwind CSS (via CDN),
 * and Vanilla JavaScript. It allows users to generate highly customizable QR codes
 * and provides AI-powered content suggestions using the OpenAI GPT API.
 *
 * How to Run:
 * 1. Ensure you have both `index.html` and `script.js` files in the same directory.
 * 2. Open `index.html` in any modern web browser (Chrome, Firefox, Edge, Safari).
 *    No server or build process is required for basic functionality.
 *
 * AI Features Setup (Optional):
 * To enable AI content suggestions, you will need an OpenAI API key.
 * 1. Visit https://platform.openai.com/signup to create an account or log in.
 * 2. Generate a new API key from your OpenAI dashboard.
 * 3. In the qrGPT app, locate the "AI API Key (Optional)" input field at the bottom
 *    of the left panel.
 * 4. Paste your OpenAI API key into this field.
 *    - Important: For security, this key is stored ONLY LOCALLY in your browser's localStorage.
 *      It is NEVER sent to any external server by this application, only directly to OpenAI's API.
 *      However, for production applications, API keys should typically be managed server-side.
 *      This method is suitable for a client-side static application demonstration.
 * 5. Ensure you have sufficient credits on your OpenAI account for API calls.
 *
 * Keyboard Shortcuts:
 * - Ctrl + Enter (or Cmd + Enter on Mac): Triggers QR code generation/update.
 * - Ctrl + Shift + S (or Cmd + Shift + S on Mac): Saves the current QR code to history.
 *
 * Core Features:
 * - Real-time QR code generation with instant updates as customization options change.
 * - Customization: Content (URL/text), Foreground Color, Background Color, Size,
 *   Error Correction Level (L, M, Q, H).
 * - Logo Integration: Option to upload and embed a center logo image (PNG/JPG) with automatic scaling.
 * - Download Options: Export generated QR codes as high-quality PNG or SVG files.
 * - History: Automatically saves the last 5 generated QR codes to browser's localStorage
 *   with thumbnails for quick preview and reuse.
 * - AI Content Suggestions: Generate catchy URLs, calls-to-action, or event info
 *   using GPT, populated into an interactive dropdown.
 * - Copy to Clipboard: Easily copy the QR code's content.
 *
 * UI/UX & Accessibility:
 * - Clean, modern, two-panel layout with clear branding.
 * - Mobile-first responsive design ensures usability across devices.
 * - Professional typography and subtle animations/transitions for a smooth experience.
 * - Semantic HTML5 structure with proper `label`s, `aria-*` attributes, and keyboard focus states
 *   to ensure a good user experience for everyone, including screen reader users.
 * - Robust error handling and loading states for a polished user experience.
 */

document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const qrContentInput = document.getElementById('qr-content');
    const qrCodeCanvas = document.getElementById('qr-code-canvas');
    const qrLogoPreview = document.getElementById('qr-logo-preview');
    const qrLoadingOverlay = document.getElementById('qr-loading-overlay');

    const qrColorInput = document.getElementById('qr-color');
    const qrColorHexInput = document.getElementById('qr-color-hex');
    const qrBgColorInput = document.getElementById('qr-bg-color');
    const qrBgColorHexInput = document.getElementById('qr-bg-color-hex');
    const qrSizeInput = document.getElementById('qr-size');
    const qrSizeValueSpan = document.getElementById('qr-size-value');
    const qrErrorCorrectionSelect = document.getElementById('qr-error-correction');
    const qrLogoUploadInput = document.getElementById('qr-logo-upload');
    const logoFilenameSpan = document.getElementById('logo-filename');
    const removeLogoBtn = document.getElementById('remove-logo-btn');

    const aiSuggestBtn = document.getElementById('ai-suggest-btn');
    const aiSuggestionsDropdown = document.getElementById('ai-suggestions-dropdown');
    const aiApiKeyInput = document.getElementById('ai-api-key');

    const copyContentBtn = document.getElementById('copy-content-btn');
    const saveQrHistoryBtn = document.getElementById('save-qr-history-btn');
    const downloadPngBtn = document.getElementById('download-png-btn');
    const downloadSvgBtn = document.getElementById('download-svg-btn');

    const qrHistoryList = document.getElementById('qr-history-list');
    const noHistoryMessage = document.getElementById('no-history-message');
    const toastContainer = document.getElementById('toast-container');

    // --- Constants & State Management ---
    const QR_HISTORY_KEY = 'qrgpt.history';
    const AI_API_KEY_KEY = 'qrgpt.aiApiKey'; // Key for storing OpenAI API key in localStorage
    const MAX_HISTORY_ITEMS = 5;
    const DEBOUNCE_DELAY = 300; // Milliseconds to wait before regenerating QR or saving API key

    // State object to hold all QR code customization settings
    const qrState = {
        content: '', // Initialized below based on default value
        color: qrColorInput.value,
        bgColor: qrBgColorInput.value,
        size: parseInt(qrSizeInput.value),
        errorCorrection: qrErrorCorrectionSelect.value,
        logo: null, // Base64 string of the logo image
        logoScale: 0.2, // Logo should occupy max 20% of QR code area
    };

    let history = []; // Array to store QR code history

    // --- Utility Functions ---
    /**
     * Displays a small, transient notification toast.
     * @param {string} message - The message to display.
     * @param {'success'|'error'|'info'} type - Type of toast for styling.
     */
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast p-3 rounded-lg shadow-md text-white text-sm ${
            type === 'success' ? 'bg-green-500' :
            type === 'error' ? 'bg-red-500' :
            'bg-gray-700'
        }`;
        toast.textContent = message;
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite'); // Announce changes to screen readers
        toastContainer.appendChild(toast);

        // Remove toast after animation finishes
        toast.addEventListener('animationend', () => toast.remove());
    }

    /**
     * Debounces a function call, ensuring it's not called too frequently.
     * @param {Function} func - The function to debounce.
     * @param {number} delay - The delay in milliseconds.
     * @returns {Function} - The debounced function.
     */
    function debounce(func, delay) {
        let timeout;
        return function(...args) {
            const context = this;
            clearTimeout(timeout);
            timeout = setTimeout(() => func.apply(context, args), delay);
        };
    }

    /**
     * Checks if a string is a valid URL.
     * @param {string} string - The string to check.
     * @returns {boolean} - True if valid URL, false otherwise.
     */
    function isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (e) {
            return false;
        }
    }

    /**
     * Ensures a URL string has 'https://' prefix if it seems like a domain but lacks protocol.
     * @param {string} content - The URL string.
     * @returns {string} - The URL with 'https://' if applicable.
     */
    function ensureHttps(content) {
        if (content.startsWith('http://') || content.startsWith('https://')) {
            return content;
        }
        // Very basic check for domain-like structure to auto-add https
        if (content.includes('.') && !content.includes(' ') && content.length > 3) {
            return 'https://' + content;
        }
        return content;
    }

    // --- QR Code Generation Logic ---
    const generateQrCode = debounce(async () => {
        const content = qrContentInput.value.trim();
        qrState.content = content; // Update state content immediately

        // Clear canvas and hide logo if content is empty or invalid
        if (!content) {
            qrCodeCanvas.getContext('2d').clearRect(0, 0, qrCodeCanvas.width, qrCodeCanvas.height);
            qrLogoPreview.classList.add('hidden');
            qrLoadingOverlay.classList.add('hidden');
            saveQrHistoryBtn.disabled = true;
            downloadPngBtn.disabled = true;
            downloadSvgBtn.disabled = true;
            return;
        }

        qrLoadingOverlay.classList.remove('hidden'); // Show loading overlay
        saveQrHistoryBtn.disabled = true; // Disable buttons during generation
        downloadPngBtn.disabled = true;
        downloadSvgBtn.disabled = true;

        // Process content (add https if it looks like a URL)
        const effectiveContent = isValidUrl(content) ? content : ensureHttps(content);
        
        // Dynamically set canvas dimensions based on chosen size
        qrCodeCanvas.width = qrState.size;
        qrCodeCanvas.height = qrState.size;

        try {
            // Generate QR code onto the canvas using node-qrcode's browser build
            // The `qrcode.min.js` linked in index.html is from `node-qrcode`
            await QRCode.toCanvas(qrCodeCanvas, effectiveContent, {
                errorCorrectionLevel: qrState.errorCorrection.toLowerCase(),
                margin: 1, // Small margin
                color: {
                    dark: qrState.color,
                    light: qrState.bgColor
                },
                width: qrState.size,
                height: qrState.size
            });

            // Handle logo overlay
            if (qrState.logo) {
                const img = new Image();
                img.onload = () => {
                    const ctx = qrCodeCanvas.getContext('2d');
                    const qrWidth = qrCodeCanvas.width;
                    const qrHeight = qrCodeCanvas.height;

                    // Calculate logo size based on QR size and specified scale
                    const logoSize = qrWidth * qrState.logoScale;
                    const logoX = (qrWidth - logoSize) / 2;
                    const logoY = (qrHeight - logoSize) / 2;

                    // Clear the center of the QR code with background color to ensure logo visibility
                    ctx.fillStyle = qrState.bgColor;
                    ctx.fillRect(logoX, logoY, logoSize, logoSize);

                    // Draw the logo image on top
                    ctx.drawImage(img, logoX, logoY, logoSize, logoSize);
                    
                    // Position and show the separate logo preview img element
                    // This element is purely for visual feedback/debugging of the logo placement
                    // and doesn't participate in the actual QR code generation.
                    qrLogoPreview.src = img.src;
                    qrLogoPreview.style.width = `${logoSize}px`;
                    qrLogoPreview.style.height = `${logoSize}px`;
                    qrLogoPreview.style.left = `${logoX}px`;
                    qrLogoPreview.style.top = `${logoY}px`;
                    qrLogoPreview.classList.remove('hidden');
                };
                img.onerror = () => {
                    showToast('Failed to load logo image. Displaying QR without logo.', 'error');
                    qrState.logo = null; // Clear logo state if it fails to load
                    qrLogoPreview.classList.add('hidden');
                    removeLogoBtn.classList.add('hidden');
                    logoFilenameSpan.textContent = 'Upload Logo Image';
                };
                img.src = qrState.logo; // This will trigger img.onload
            } else {
                qrLogoPreview.classList.add('hidden'); // Hide logo if none selected
            }
        } catch (error) {
            console.error('Error generating QR code:', error);
            showToast('Error generating QR code. Please check content or settings.', 'error');
            qrCodeCanvas.getContext('2d').clearRect(0, 0, qrCodeCanvas.width, qrCodeCanvas.height); // Clear canvas on error
            qrLogoPreview.classList.add('hidden');
        } finally {
            qrLoadingOverlay.classList.add('hidden'); // Hide loading overlay
            saveQrHistoryBtn.disabled = false; // Re-enable buttons
            downloadPngBtn.disabled = false;
            downloadSvgBtn.disabled = false;
        }
    }, DEBOUNCE_DELAY);

    // --- Input & Customization Event Handlers ---
    function updateQrStateAndGenerate(key, value) {
        qrState[key] = value;
        generateQrCode();
    }

    qrContentInput.addEventListener('input', () => updateQrStateAndGenerate('content', qrContentInput.value));

    qrColorInput.addEventListener('input', (e) => {
        const hex = e.target.value;
        qrColorHexInput.value = hex.toUpperCase();
        updateQrStateAndGenerate('color', hex);
    });
    qrColorHexInput.addEventListener('input', (e) => {
        let hex = e.target.value.trim();
        if (!hex.startsWith('#')) hex = '#' + hex;
        // Validate hex format before updating
        if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex)) {
            qrColorInput.value = hex;
            updateQrStateAndGenerate('color', hex);
        } else if (hex.length >= 7) { // If it's long enough but invalid, show error
            showToast('Invalid hex color format. E.g., #000000 or #FFF', 'error');
        }
    });

    qrBgColorInput.addEventListener('input', (e) => {
        const hex = e.target.value;
        qrBgColorHexInput.value = hex.toUpperCase();
        updateQrStateAndGenerate('bgColor', hex);
    });
    qrBgColorHexInput.addEventListener('input', (e) => {
        let hex = e.target.value.trim();
        if (!hex.startsWith('#')) hex = '#' + hex;
        if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex)) {
            qrBgColorInput.value = hex;
            updateQrStateAndGenerate('bgColor', hex);
        } else if (hex.length >= 7) {
            showToast('Invalid hex color format. E.g., #FFFFFF or #FFF', 'error');
        }
    });

    qrSizeInput.addEventListener('input', (e) => {
        const size = parseInt(e.target.value);
        qrSizeValueSpan.textContent = `${size}px`;
        updateQrStateAndGenerate('size', size);
    });

    qrErrorCorrectionSelect.addEventListener('change', (e) => {
        updateQrStateAndGenerate('errorCorrection', e.target.value);
    });

    qrLogoUploadInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            // Validate file type and size
            const allowedTypes = ['image/png', 'image/jpeg'];
            const maxSize = 2 * 1024 * 1024; // 2MB

            if (!allowedTypes.includes(file.type)) {
                showToast('Only PNG and JPG images are allowed for logo.', 'error');
                e.target.value = ''; // Clear file input
                return;
            }
            if (file.size > maxSize) {
                showToast('Logo file size too large (max 2MB).', 'error');
                e.target.value = '';
                return;
            }

            const reader = new FileReader();
            reader.onload = (loadEvent) => {
                qrState.logo = loadEvent.target.result; // Store base64 string
                logoFilenameSpan.textContent = file.name;
                removeLogoBtn.classList.remove('hidden');
                generateQrCode();
            };
            reader.onerror = () => {
                showToast('Failed to read logo file.', 'error');
                qrState.logo = null;
                e.target.value = '';
                logoFilenameSpan.textContent = 'Upload Logo Image';
                removeLogoBtn.classList.add('hidden');
                generateQrCode();
            };
            reader.readAsDataURL(file);
        } else {
            // If user cancels file selection
            qrState.logo = null;
            logoFilenameSpan.textContent = 'Upload Logo Image';
            removeLogoBtn.classList.add('hidden');
            generateQrCode();
        }
    });

    removeLogoBtn.addEventListener('click', () => {
        qrState.logo = null;
        qrLogoUploadInput.value = ''; // Clear file input
        logoFilenameSpan.textContent = 'Upload Logo Image';
        removeLogoBtn.classList.add('hidden');
        generateQrCode();
        showToast('Logo removed.', 'info');
    });

    // --- AI Integration ---
    let aiDropdownOpen = false;
    const aiArrowIcon = aiSuggestBtn.querySelector('.ai-arrow-down');

    aiSuggestBtn.addEventListener('click', async () => {
        aiDropdownOpen = !aiDropdownOpen;
        toggleAiSuggestionsDropdown(aiDropdownOpen);

        if (aiDropdownOpen) {
            const apiKey = aiApiKeyInput.value.trim();
            aiSuggestionsDropdown.innerHTML = `<p class="p-4 text-center text-gray-500 ai-loading-text">Loading suggestions...</p>`;

            if (!apiKey) {
                aiSuggestionsDropdown.innerHTML = `<p class="p-4 text-center text-red-500">Please enter your OpenAI API Key to get suggestions.</p>`;
                return;
            }

            try {
                const currentContent = qrContentInput.value.trim();
                // Prompt engineering for diverse and useful QR content suggestions
                const prompt = `Generate 5 diverse, concise, modern, and catchy content suggestions for a QR code. 
                Each suggestion should be a URL or a short, actionable phrase/text. 
                Focus on common use cases:
                - Website links (e.g., brand, portfolio, product pages)
                - Social media profiles (e.g., Instagram, LinkedIn)
                - Event info (e.g., "Join us at...", "Get your tickets here")
                - Wi-Fi configuration (e.g., "WIFI:S:MyNetwork;T:WPA;P:MyPassword;;")
                - Marketing messages (e.g., "Scan for exclusive offers", "Download our app")
                - Contact info (e.g., "Call us now!", "Save our number")

                Ensure variety in length and type. Format each suggestion as a plain text string on a new line.
                
                Current context or user input for inspiration (if any): "${currentContent}"`;

                const response = await fetch('https://api.openai.com/v1/chat/completions', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: 'gpt-3.5-turbo', // Can be 'gpt-4o' or other models based on availability/cost
                        messages: [{ role: 'user', content: prompt }],
                        temperature: 0.7, // Creativity level
                        max_tokens: 200,  // Max tokens for AI's response
                        n: 1              // Number of completions to generate
                    })
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error ? errorData.error.message : `API Error: ${response.status}`);
                }

                const data = await response.json();
                const suggestionsText = data.choices[0]?.message?.content.trim();

                if (!suggestionsText) {
                    throw new Error('No suggestions received from AI.');
                }

                const suggestions = suggestionsText.split('\n').filter(s => s.trim() !== '').slice(0, 5); // Max 5 suggestions

                aiSuggestionsDropdown.innerHTML = ''; // Clear loading message

                if (suggestions.length === 0) {
                    aiSuggestionsDropdown.innerHTML = `<p class="p-4 text-center text-gray-500">No suggestions found. Try again.</p>`;
                } else {
                    suggestions.forEach(suggestion => {
                        const item = document.createElement('div');
                        item.className = 'p-3 hover:bg-blue-50 cursor-pointer text-gray-800 border-b border-gray-100 last:border-b-0 transition-colors duration-150 text-sm';
                        item.textContent = suggestion;
                        item.setAttribute('role', 'option');
                        item.tabIndex = 0; // Make it keyboard focusable
                        item.addEventListener('click', () => {
                            qrContentInput.value = suggestion.trim(); // Trim content from AI
                            generateQrCode();
                            toggleAiSuggestionsDropdown(false);
                            qrContentInput.focus(); // Return focus to the input
                            showToast('AI suggestion applied!', 'info');
                        });
                        item.addEventListener('keydown', (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                qrContentInput.value = suggestion.trim();
                                generateQrCode();
                                toggleAiSuggestionsDropdown(false);
                                qrContentInput.focus();
                                showToast('AI suggestion applied!', 'info');
                            }
                        });
                        aiSuggestionsDropdown.appendChild(item);
                    });
                }
            } catch (error) {
                console.error('AI Suggestion Error:', error);
                aiSuggestionsDropdown.innerHTML = `<p class="p-4 text-center text-red-500">AI suggestion failed: ${error.message}.</p>`;
                showToast(`AI suggestion failed: ${error.message}`, 'error');
            }
        }
    });

    /**
     * Toggles the visibility and animation of the AI suggestions dropdown.
     * @param {boolean} open - True to open, false to close.
     */
    function toggleAiSuggestionsDropdown(open) {
        aiDropdownOpen = open;
        aiSuggestionsDropdown.classList.toggle('hidden', !open);
        // Use opacity and translate for smooth transition
        aiSuggestionsDropdown.classList.toggle('opacity-100', open);
        aiSuggestionsDropdown.classList.toggle('translate-y-0', open);
        aiSuggestionsDropdown.classList.toggle('opacity-0', !open);
        aiSuggestionsDropdown.classList.toggle('translate-y-2', !open);
        aiSuggestBtn.setAttribute('aria-expanded', open);
        aiArrowIcon.style.transform = open ? 'rotate(180deg)' : 'rotate(0deg)';
    }

    // Close AI suggestions dropdown if clicked outside
    document.addEventListener('click', (event) => {
        if (aiDropdownOpen && !aiSuggestBtn.contains(event.target) && !aiSuggestionsDropdown.contains(event.target)) {
            toggleAiSuggestionsDropdown(false);
        }
    });

    // Save/Load AI API Key to/from localStorage
    aiApiKeyInput.addEventListener('input', debounce(() => {
        localStorage.setItem(AI_API_KEY_KEY, aiApiKeyInput.value.trim());
        showToast('AI API Key saved locally.', 'success');
    }, DEBOUNCE_DELAY));

    function loadAiApiKey() {
        const key = localStorage.getItem(AI_API_KEY_KEY);
        if (key) {
            aiApiKeyInput.value = key;
        }
    }

    // --- Download Functions ---
    downloadPngBtn.addEventListener('click', () => {
        if (!qrCodeCanvas.getContext('2d').getImageData(0, 0, qrCodeCanvas.width, qrCodeCanvas.height).data.some(channel => channel !== 0)) {
            showToast('No QR code to download. Please enter content first.', 'error');
            return;
        }
        const dataURL = qrCodeCanvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataURL;
        link.download = `qrgpt-${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('QR code downloaded as PNG!', 'success');
    });

    downloadSvgBtn.addEventListener('click', async () => {
        const content = qrContentInput.value.trim();
        if (!content) {
            showToast('No QR code to download. Please enter content first.', 'error');
            return;
        }

        try {
            // `node-qrcode`'s browser build (`qrcode.min.js`) supports toDataURL for SVG
            const options = {
                errorCorrectionLevel: qrState.errorCorrection.toLowerCase(),
                margin: 1,
                color: {
                    dark: qrState.color,
                    light: qrState.bgColor
                }
            };

            const svgDataURL = await QRCode.toDataURL(content, options);
            
            // For SVG download, we might need to remove logo from the SVG.
            // Node-qrcode doesn't draw logo, it only produces the core QR.
            // If the logo was embedded, it would be a separate layer drawn on canvas.
            // So the SVG will be pure QR.
            const link = document.createElement('a');
            link.href = svgDataURL;
            link.download = `qrgpt-${Date.now()}.svg`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast('QR code downloaded as SVG!', 'success');
        } catch (err) {
            console.error('Error generating SVG:', err);
            showToast('Failed to download SVG. Check console for details.', 'error');
        }
    });

    // --- Copy Content to Clipboard ---
    copyContentBtn.addEventListener('click', () => {
        const content = qrContentInput.value.trim();
        if (content) {
            navigator.clipboard.writeText(content)
                .then(() => showToast('QR content copied to clipboard!', 'success'))
                .catch(err => {
                    console.error('Failed to copy text: ', err);
                    showToast('Failed to copy content.', 'error');
                });
        } else {
            showToast('No content to copy!', 'info');
        }
    });

    // --- History Management ---
    /**
     * Saves the current QR code's settings and a thumbnail to localStorage.
     */
    function saveQrToHistory() {
        const content = qrContentInput.value.trim();
        if (!content) {
            showToast('Cannot save an empty QR code to history.', 'error');
            return;
        }

        // Create a temporary canvas for the history thumbnail to ensure consistent size
        const tempCanvas = document.createElement('canvas');
        const thumbnailSize = 100; // Smaller size for history thumbnail
        tempCanvas.width = thumbnailSize;
        tempCanvas.height = thumbnailSize;

        // Draw the current QR code onto the temp canvas
        QRCode.toCanvas(tempCanvas, content, {
            errorCorrectionLevel: qrState.errorCorrection.toLowerCase(),
            margin: 1,
            color: {
                dark: qrState.color,
                light: qrState.bgColor
            },
            width: thumbnailSize,
            height: thumbnailSize
        }).then(() => {
            if (qrState.logo) {
                const img = new Image();
                img.onload = () => {
                    const ctx = tempCanvas.getContext('2d');
                    const logoSize = thumbnailSize * qrState.logoScale;
                    const logoX = (thumbnailSize - logoSize) / 2;
                    const logoY = (thumbnailSize - logoSize) / 2;
                    ctx.fillStyle = qrState.bgColor;
                    ctx.fillRect(logoX, logoY, logoSize, logoSize);
                    ctx.drawImage(img, logoX, logoY, logoSize, logoSize);
                    finalizeSave();
                };
                img.onerror = () => {
                    console.warn("Could not load logo for history thumbnail. Saving without it.");
                    finalizeSave();
                };
                img.src = qrState.logo;
            } else {
                finalizeSave();
            }
        }).catch(err => {
            console.error("Failed to generate thumbnail for history:", err);
            showToast("Failed to save QR to history (thumbnail error).", 'error');
        });

        function finalizeSave() {
            const newQr = {
                id: crypto.randomUUID(), // Generate a unique ID for each history item
                content: content,
                color: qrState.color,
                bgColor: qrState.bgColor,
                size: qrState.size,
                errorCorrection: qrState.errorCorrection,
                logo: qrState.logo, // Store base64 of logo for full restoration
                createdAt: Date.now(),
                thumbnail: tempCanvas.toDataURL('image/png') // Store small thumbnail
            };

            history.unshift(newQr); // Add to the beginning (most recent first)
            if (history.length > MAX_HISTORY_ITEMS) {
                history = history.slice(0, MAX_HISTORY_ITEMS); // Keep only the latest N items
            }
            localStorage.setItem(QR_HISTORY_KEY, JSON.stringify(history));
            renderHistory();
            showToast('QR code saved to history!', 'success');
        }
    }

    saveQrHistoryBtn.addEventListener('click', saveQrToHistory);

    /**
     * Loads saved QR codes from localStorage and renders them.
     */
    function loadHistory() {
        const storedHistory = localStorage.getItem(QR_HISTORY_KEY);
        if (storedHistory) {
            try {
                history = JSON.parse(storedHistory);
            } catch (e) {
                console.error("Failed to parse history from localStorage:", e);
                history = []; // Clear corrupted history
                showToast("Corrupted history data, cleared.", "error");
            }
        } else {
            history = [];
        }
        renderHistory();
    }

    /**
     * Renders the history items into the DOM.
     */
    function renderHistory() {
        qrHistoryList.innerHTML = ''; // Clear previous history items
        if (history.length === 0) {
            noHistoryMessage.classList.remove('hidden');
        } else {
            noHistoryMessage.classList.add('hidden');
            history.forEach(item => {
                const historyItem = document.createElement('div');
                historyItem.className = 'history-item flex-shrink-0 w-24 sm:w-32 p-2 bg-gray-50 rounded-lg shadow-sm cursor-pointer hover:bg-gray-100 transition-colors duration-200 group relative';
                historyItem.setAttribute('role', 'button');
                historyItem.setAttribute('aria-label', `Load QR code for ${item.content.substring(0, 30)}...`);
                historyItem.tabIndex = 0; // Make focusable for keyboard navigation

                // Add tooltip for full content preview
                const tooltip = document.createElement('span');
                tooltip.className = 'absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 text-xs text-white bg-gray-800 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap';
                tooltip.textContent = item.content;
                historyItem.appendChild(tooltip);

                const img = document.createElement('img');
                img.src = item.thumbnail;
                img.alt = `Thumbnail for ${item.content.substring(0, 20)}...`;
                img.className = 'w-full h-auto rounded';
                historyItem.appendChild(img);

                const contentPreview = document.createElement('p');
                contentPreview.className = 'text-xs text-gray-600 mt-1 truncate';
                contentPreview.textContent = item.content;
                historyItem.appendChild(contentPreview);

                historyItem.addEventListener('click', () => {
                    loadQrFromHistory(item);
                    showToast('QR code loaded from history!', 'info');
                });
                historyItem.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault(); // Prevent scrolling for spacebar
                        loadQrFromHistory(item);
                        showToast('QR code loaded from history!', 'info');
                    }
                });
                qrHistoryList.appendChild(historyItem);
            });
        }
    }

    /**
     * Loads a QR code's settings from a history item into the UI.
     * @param {object} item - The history item object.
     */
    function loadQrFromHistory(item) {
        // Update input fields
        qrContentInput.value = item.content;
        qrColorInput.value = item.color;
        qrColorHexInput.value = item.color.toUpperCase();
        qrBgColorInput.value = item.bgColor;
        qrBgColorHexInput.value = item.bgColor.toUpperCase();
        qrSizeInput.value = item.size;
        qrSizeValueSpan.textContent = `${item.size}px`;
        qrErrorCorrectionSelect.value = item.errorCorrection;
        
        // Update internal state
        qrState.content = item.content;
        qrState.color = item.color;
        qrState.bgColor = item.bgColor;
        qrState.size = item.size;
        qrState.errorCorrection = item.errorCorrection;
        qrState.logo = item.logo; // This will trigger logo rendering

        // Update logo UI elements
        qrLogoUploadInput.value = ''; // Clear file input's visual state
        logoFilenameSpan.textContent = item.logo ? 'Logo Loaded' : 'Upload Logo Image';
        removeLogoBtn.classList.toggle('hidden', !item.logo);
        
        generateQrCode(); // Re-generate QR with loaded settings
    }

    // --- Keyboard Shortcuts ---
    document.addEventListener('keydown', (e) => {
        // Ctrl+Enter (or Cmd+Enter on Mac) to generate/update QR
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            generateQrCode();
            showToast('Generating QR code...', 'info');
        }
        // Ctrl+Shift+S (or Cmd+Shift+S on Mac) to save QR
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'S' || e.key === 's')) {
            e.preventDefault();
            saveQrToHistory();
        }
    });

    // --- Initialization on Page Load ---
    loadAiApiKey(); // Load OpenAI API key from local storage
    loadHistory(); // Load and display QR code history
    qrContentInput.value = 'https://qrgpt.app'; // Set initial content
    generateQrCode(); // Generate initial QR code with default content and settings
});