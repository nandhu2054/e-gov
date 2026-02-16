let sessionId = null;
let selectedService = null;
let selectedAction = null;
let currentStep = 'service_selection';
let formData = {};
let missingFields = [];
let currentField = null;

// Add message to chat
function addMessage(content, isUser = false) {
    const messagesContainer = document.getElementById('chatMessages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isUser ? 'user-message' : 'ai-message'}`;
    
    messageDiv.innerHTML = `
        <div class="avatar">${isUser ? '👤' : '🤖'}</div>
        <div class="content">${content}</div>
    `;
    
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Show typing indicator
function showTyping() {
    const messagesContainer = document.getElementById('chatMessages');
    const typingDiv = document.createElement('div');
    typingDiv.className = 'typing-indicator';
    typingDiv.id = 'typing';
    typingDiv.innerHTML = `
        <div class="avatar">🤖</div>
        <div class="typing-dots">
            <span></span><span></span><span></span>
        </div>
    `;
    messagesContainer.appendChild(typingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function hideTyping() {
    const typing = document.getElementById('typing');
    if (typing) typing.remove();
}

// Service selection
async function selectService(service) {
    selectedService = service;
    addMessage(`I'd like help with ${service.toUpperCase()} services.`, true);
    
    showTyping();
    
    try {
        const res = await fetch(`http://127.0.0.1:8000/start?service=${service}`, {
            method: "POST"
        });
        const data = await res.json();
        sessionId = data.session_id;
        
        setTimeout(() => {
            hideTyping();
            if (service === 'aadhaar') {
                addMessage(`I'll help you with Aadhaar services. Let me collect your details first.
                    <div class="quick-buttons">
                        <button onclick="selectAction('apply')">Apply New Aadhaar</button>
                        <button onclick="selectAction('track')">Track Status</button>
                        <button onclick="selectAction('update')">Update/Correct</button>
                        <button onclick="selectAction('download')">Download Card</button>
                    </div>`);
            } else {
                addMessage(`Great! I can help you with ${service.toUpperCase()} services. What would you like to do?
                    <div class="quick-buttons">
                        <button onclick="selectAction('apply')">Apply New</button>
                        <button onclick="selectAction('track')">Track Status</button>
                        <button onclick="selectAction('update')">Update/Correct</button>
                        <button onclick="selectAction('download')">Download Card</button>
                    </div>`);
            }
        }, 1000);
        
    } catch (error) {
        hideTyping();
        addMessage('Sorry, I encountered an error. Please try again.');
    }
}

// Action selection
async function selectAction(action) {
    selectedAction = action;
    
    // Handle download action
    if (action === 'download') {
        addMessage(`I want to download my ${selectedService.toUpperCase()} card.`, true);
        showTyping();
        setTimeout(() => {
            hideTyping();
            addMessage('Please provide your Application/Enrollment ID to generate your card:');
            showTextInput();
            currentField = 'downloadId';
        }, 1000);
        return;
    }
    
    addMessage(`I want to ${action} my ${selectedService.toUpperCase()}.`, true);
    
    showTyping();
    
    try {
        const res = await fetch("http://127.0.0.1:8000/select-action", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                session_id: sessionId,
                action: action
            })
        });
        
        const data = await res.json();
        
        setTimeout(() => {
            hideTyping();
            
            if (data.stage === "select_update_type") {
                let updateOptions = data.message + '<br><br>';
                data.update_options.forEach(option => {
                    updateOptions += `<div class="quick-buttons" style="margin:5px 0;"><button onclick="selectUpdateType('${option}')">${option.charAt(0).toUpperCase() + option.slice(1)}</button></div>`;
                });
                addMessage(updateOptions);
            } else if (data.stage === "document_upload") {
                addMessage(data.message);
                showFileInput();
            } else if (data.stage === "collecting_info") {
                if (action === 'track') {
                    addMessage('Please provide your Application ID:');
                    showTextInput();
                    currentField = 'applicationId';
                } else {
                    startFormCollection(data.missing_fields);
                }
            }
        }, 1500);
        
    } catch (error) {
        hideTyping();
        addMessage('Sorry, I encountered an error. Please try again.');
    }
}

// Select update type
async function selectUpdateType(updateType) {
    addMessage(`I want to update my ${updateType}`, true);
    
    showTyping();
    
    try {
        const res = await fetch("http://127.0.0.1:8000/select-update-type", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                session_id: sessionId,
                update_type: updateType
            })
        });
        
        const data = await res.json();
        
        setTimeout(() => {
            hideTyping();
            
            if (data.stage === "collecting_info") {
                startFormCollection(data.missing_fields);
            } else if (data.stage === "document_upload") {
                addMessage(data.message);
                showFileInput();
            } else {
                addMessage(data.message);
                showFileInput();
            }
        }, 1000);
        
    } catch (error) {
        hideTyping();
        addMessage('Sorry, I encountered an error. Please try again.');
    }
}

// Show file input
function showFileInput() {
    document.getElementById('fileInput').style.display = 'flex';
    document.getElementById('chatInput').style.display = 'none';
}

// Show text input
function showTextInput() {
    document.getElementById('fileInput').style.display = 'none';
    document.getElementById('chatInput').style.display = 'flex';
    document.getElementById('userInput').focus();
}

// Upload file
async function uploadFile() {
    const fileInput = document.getElementById('fileUpload');
    const file = fileInput.files[0];
    
    if (!file) {
        addMessage('Please select a file to upload.');
        return;
    }
    
    // Immediately hide file upload section
    document.getElementById('fileInput').style.display = 'none';
    document.getElementById('chatInput').style.display = 'flex';
    
    addMessage(`📎 Uploaded: ${file.name}`, true);
    showTyping();
    
    const formData = new FormData();
    formData.append('session_id', sessionId);
    formData.append('file', file);
    
    try {
        const res = await fetch("http://127.0.0.1:8000/upload", {
            method: "POST",
            body: formData
        });
        
        const data = await res.json();
        
        setTimeout(() => {
            hideTyping();
            
            if (data.extracted_data) {
                let extractedInfo = 'Great! I extracted the following information from your document:<br><br>';
                Object.keys(data.extracted_data).forEach(key => {
                    if (data.extracted_data[key]) {
                        extractedInfo += `• <strong>${formatFieldName(key)}:</strong> ${data.extracted_data[key]}<br>`;
                    }
                });
                extractedInfo += '<br>Is this information correct?';
                
                addMessage(extractedInfo + `
                    <div class="quick-buttons">
                        <button onclick="confirmExtracted()">Continue</button>
                        <button onclick="editExtracted()">Edit</button>
                    </div>`);
                    
                formData = data.extracted_data;
            }
        }, 2000);
        
    } catch (error) {
        hideTyping();
        addMessage('Sorry, I had trouble processing your document. Please try again.');
    }
}

// Confirm extracted data
async function confirmExtracted() {
    addMessage('Yes, the information is correct.', true);
    
    showTyping();
    
    try {
        const res = await fetch("http://127.0.0.1:8000/update-extracted", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                session_id: sessionId,
                updated_data: formData
            })
        });
        
        const data = await res.json();
        
        setTimeout(() => {
            hideTyping();
            
            if (data.missing_fields && data.missing_fields.length > 0) {
                addMessage('I need a few more details to complete your application.');
                startFormCollection(data.missing_fields);
            } else {
                completeProcess();
            }
        }, 1000);
        
    } catch (error) {
        hideTyping();
        addMessage('Sorry, I encountered an error. Please try again.');
    }
}



// Edit extracted data
function editExtracted() {
    addMessage("I'd like to edit some information.", true);
    
    showTyping();
    setTimeout(() => {
        hideTyping();
        addMessage('You can edit this information on the website after I redirect you there.<br><br><div class="quick-buttons"><button onclick="confirmExtracted()">Done</button></div>');
    }, 1000);
}

// Edit specific field
function editField(fieldName) {
    addMessage(`Edit ${formatFieldName(fieldName)}`, true);
    addMessage(`Current ${formatFieldName(fieldName)}: ${formData[fieldName]}<br><br>Please enter the new ${formatFieldName(fieldName)}:`);
    currentField = fieldName;
    document.getElementById('userInput').focus();
}

// Edit specific field
function editField(fieldName) {
    addMessage(`Change ${formatFieldName(fieldName)}`, true);
    addMessage(`Please enter the new ${formatFieldName(fieldName)}:`);
    currentField = fieldName;
    document.getElementById('userInput').focus();
}

// Start form collection
function startFormCollection(fields) {
    missingFields = [...fields]; // Create a copy
    addMessage(`I need ${fields.length} more detail${fields.length > 1 ? 's' : ''} from you:`);
    
    setTimeout(() => {
        askNextField();
    }, 500);
}

// Ask next field
function askNextField() {
    if (missingFields.length > 0) {
        const nextField = missingFields[0]; // Don't shift yet, do it in sendMessage
        addMessage(`Please provide your ${formatFieldName(nextField)}:`);
        showTextInput();
        document.getElementById('userInput').focus();
    } else {
        // All fields collected, update server
        updateFormData();
    }
}

// Update form data on server
async function updateFormData() {
    showTyping();
    
    try {
        const res = await fetch("http://127.0.0.1:8000/update-extracted", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                session_id: sessionId,
                updated_data: formData
            })
        });
        
        const data = await res.json();
        
        setTimeout(() => {
            hideTyping();
            
            if (data.missing_fields && data.missing_fields.length > 0) {
                addMessage('I still need a few more details:');
                startFormCollection(data.missing_fields);
            } else {
                addMessage('Perfect! I have all the information needed now.');
                completeProcess();
            }
        }, 1000);
        
    } catch (error) {
        hideTyping();
        addMessage('Sorry, I encountered an error. Please try again.');
    }
}

// Send message
async function sendMessage() {
    const input = document.getElementById('userInput');
    const value = input.value.trim();
    
    if (!value) return;
    
    addMessage(value, true);
    input.value = '';
    
    // If no session started, handle as general chat
    if (!sessionId) {
        showTyping();
        try {
            const res = await fetch("http://127.0.0.1:8000/chat", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({message: value})
            });
            const data = await res.json();
            setTimeout(() => {
                hideTyping();
                addMessage(data.response);
            }, 1000);
        } catch (error) {
            hideTyping();
            addMessage('Sorry, I encountered an error. Please try again.');
        }
        return;
    }
    
    if (selectedAction === 'track' && currentField === 'applicationId') {
        await trackApplication(value);
        return;
    }
    
    if (selectedAction === 'download' && currentField === 'downloadId') {
        await downloadCard(value);
        return;
    }
    
    // Handle edit mode
    if (window.editMode) {
        handleEditRequest(value);
        return;
    }
    
    // Check if user wants to finish editing
    if (value.toLowerCase().includes('done') || value.toLowerCase().includes('finished') || value.toLowerCase().includes('continue')) {
        confirmExtracted();
        return;
    }
    
    // Handle field editing
    if (currentField) {
        formData[currentField] = value;
        
        showTyping();
        setTimeout(() => {
            hideTyping();
            addMessage(`✅ Updated ${formatFieldName(currentField)} to: <strong>${value}</strong>`);
            currentField = null;
            
            // Ask if user wants to edit more or continue
            setTimeout(() => {
                addMessage('Would you like to edit anything else?<br><br><div class="quick-buttons"><button onclick="editExtracted()">Edit More</button><button onclick="confirmExtracted()">Done Editing</button></div>');
            }, 1000);
        }, 800);
    } else if (missingFields.length > 0) {
        // Handle missing fields collection
        const fieldName = missingFields.shift();
        formData[fieldName] = value;
        
        showTyping();
        setTimeout(() => {
            hideTyping();
            addMessage(`Got it! <strong>${formatFieldName(fieldName)}:</strong> ${value}`);
            
            // Continue with next field or complete
            setTimeout(() => {
                askNextField();
            }, 500);
        }, 800);
    }
}

// Handle edit requests
function handleEditRequest(request) {
    const lowerRequest = request.toLowerCase();
    
    // Find which field user wants to edit
    let fieldToEdit = null;
    Object.keys(formData).forEach(key => {
        const fieldName = formatFieldName(key).toLowerCase();
        if (lowerRequest.includes(fieldName.toLowerCase()) || lowerRequest.includes(key.toLowerCase())) {
            fieldToEdit = key;
        }
    });
    
    if (fieldToEdit) {
        addMessage(`What's the new ${formatFieldName(fieldToEdit)}?`);
        currentField = fieldToEdit;
        window.editMode = false;
    } else {
        // Show available fields
        let availableFields = 'I can help you change:<br>';
        Object.keys(formData).forEach(key => {
            availableFields += `• ${formatFieldName(key)}: ${formData[key]}<br>`;
        });
        availableFields += '<br>Which one would you like to change?';
        addMessage(availableFields);
    }
}

// Track application
async function trackApplication(applicationId) {
    showTyping();
    
    try {
        const res = await fetch("http://127.0.0.1:8000/track-application", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                session_id: sessionId,
                application_id: applicationId
            })
        });
        
        const data = await res.json();
        
        setTimeout(() => {
            hideTyping();
            
            if (data.found) {
                const statusHtml = `
                    <div class="status-display">
                        <div class="status-badge status-${data.status.toLowerCase().replace(/\s+/g, '-')}">${data.status}</div>
                        <p><strong>Application ID:</strong> ${data.application_id}</p>
                        <p><strong>Service:</strong> ${data.service}</p>
                        <p><strong>Type:</strong> ${data.type || 'application'}</p>
                        <p><strong>Submitted:</strong> ${data.submitted_date}</p>
                        ${data.applicant_name ? `<p><strong>Name:</strong> ${data.applicant_name}</p>` : ''}
                    </div>
                `;
                addMessage(`Here's your application status:${statusHtml}`);
            } else {
                addMessage(data.message);
            }
            
            document.getElementById('chatInput').style.display = 'none';
        }, 1500);
        
    } catch (error) {
        hideTyping();
        addMessage("Sorry, I couldn't retrieve the status. Please check your Application ID and try again.");
    }
}

// Download card
async function downloadCard(applicationId) {
    showTyping();
    
    try {
        const res = await fetch("http://127.0.0.1:8000/download-card", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                session_id: sessionId,
                application_id: applicationId,
                service: selectedService
            })
        });
        
        const data = await res.json();
        
        setTimeout(() => {
            hideTyping();
            
            if (data.success) {
                addMessage('Great! I found your application. Generating your card now...');
                
                setTimeout(() => {
                    showTyping();
                    setTimeout(() => {
                        hideTyping();
                        
                        // Display card preview
                        let cardHtml = '';
                        if (selectedService === 'aadhaar') {
                            cardHtml = `
                                <div id="cardPreview" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 25px; border-radius: 10px; position: relative; margin: 20px 0;">
                                    <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); font-size: 60px; opacity: 0.1; font-weight: bold; pointer-events: none;">DEMO</div>
                                    <div style="text-align: center; margin-bottom: 20px; border-bottom: 2px solid white; padding-bottom: 10px;">
                                        <h3 style="font-size: 24px; margin: 0 0 5px 0;">आधार / AADHAAR</h3>
                                        <p style="font-size: 12px; margin: 0;">Government of India</p>
                                    </div>
                                    <div style="display: flex; gap: 20px;">
                                        <div style="width: 100px; height: 120px; background: #ddd; border: 2px solid white; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #666;">Photo</div>
                                        <div style="flex: 1;">
                                            <div style="margin-bottom: 10px;"><label style="font-size: 11px; opacity: 0.8;">Name</label><div style="font-size: 16px; font-weight: bold;">${data.cardData.name}</div></div>
                                            <div style="margin-bottom: 10px;"><label style="font-size: 11px; opacity: 0.8;">Father's Name</label><div style="font-size: 16px; font-weight: bold;">${data.cardData.fatherName || '-'}</div></div>
                                            <div style="margin-bottom: 10px;"><label style="font-size: 11px; opacity: 0.8;">Date of Birth</label><div style="font-size: 16px; font-weight: bold;">${data.cardData.dob}</div></div>
                                            <div style="margin-bottom: 10px;"><label style="font-size: 11px; opacity: 0.8;">Gender</label><div style="font-size: 16px; font-weight: bold;">${data.cardData.gender}</div></div>
                                            <div style="margin-bottom: 10px;"><label style="font-size: 11px; opacity: 0.8;">Address</label><div style="font-size: 16px; font-weight: bold;">${data.cardData.address}</div></div>
                                        </div>
                                    </div>
                                    <div style="text-align: center; margin-top: 15px; padding-top: 15px; border-top: 2px solid white; font-size: 20px; letter-spacing: 3px; font-weight: bold;">${data.cardData.aadhaarNumber}</div>
                                </div>
                            `;
                        } else if (selectedService === 'pan') {
                            cardHtml = `
                                <div id="cardPreview" style="background: linear-gradient(to right, #1e3c72, #2a5298); color: white; padding: 25px; border-radius: 10px; position: relative; margin: 20px 0;">
                                    <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); font-size: 60px; opacity: 0.1; font-weight: bold; pointer-events: none;">DEMO</div>
                                    <div style="text-align: center; margin-bottom: 20px;">
                                        <h3 style="font-size: 20px; margin: 0 0 5px 0;">INCOME TAX DEPARTMENT</h3>
                                        <p style="font-size: 12px; opacity: 0.9; margin: 0;">Permanent Account Number Card</p>
                                    </div>
                                    <div style="display: flex; gap: 20px;">
                                        <div style="width: 90px; height: 110px; background: #ddd; border: 2px solid white; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #666;">Photo</div>
                                        <div style="flex: 1;">
                                            <div style="margin-bottom: 8px;"><label style="font-size: 10px; opacity: 0.8;">Name</label><div style="font-size: 14px; font-weight: bold;">${data.cardData.name}</div></div>
                                            <div style="margin-bottom: 8px;"><label style="font-size: 10px; opacity: 0.8;">Father's Name</label><div style="font-size: 14px; font-weight: bold;">${data.cardData.fatherName}</div></div>
                                            <div style="margin-bottom: 8px;"><label style="font-size: 10px; opacity: 0.8;">Date of Birth</label><div style="font-size: 14px; font-weight: bold;">${data.cardData.dob}</div></div>
                                        </div>
                                    </div>
                                    <div style="text-align: center; margin-top: 15px; padding: 10px; background: rgba(255,255,255,0.2); border-radius: 5px; font-size: 22px; letter-spacing: 4px; font-weight: bold;">${data.cardData.panNumber}</div>
                                </div>
                            `;
                        } else if (selectedService === 'voter') {
                            cardHtml = `
                                <div id="cardPreview" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; padding: 25px; border-radius: 10px; position: relative; margin: 20px 0;">
                                    <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); font-size: 60px; opacity: 0.1; font-weight: bold; pointer-events: none;">DEMO</div>
                                    <div style="text-align: center; margin-bottom: 20px; border-bottom: 2px solid white; padding-bottom: 10px;">
                                        <h3 style="font-size: 22px; margin: 0 0 5px 0;">ELECTION COMMISSION OF INDIA</h3>
                                        <p style="font-size: 12px; margin: 0;">Voter Identity Card</p>
                                    </div>
                                    <div style="display: flex; gap: 20px;">
                                        <div style="width: 95px; height: 115px; background: #ddd; border: 2px solid white; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #666;">Photo</div>
                                        <div style="flex: 1;">
                                            <div style="margin-bottom: 8px;"><label style="font-size: 11px; opacity: 0.8;">Name</label><div style="font-size: 15px; font-weight: bold;">${data.cardData.name}</div></div>
                                            <div style="margin-bottom: 8px;"><label style="font-size: 11px; opacity: 0.8;">Father's/Husband's Name</label><div style="font-size: 15px; font-weight: bold;">${data.cardData.relationName}</div></div>
                                            <div style="margin-bottom: 8px;"><label style="font-size: 11px; opacity: 0.8;">Date of Birth</label><div style="font-size: 15px; font-weight: bold;">${data.cardData.dob}</div></div>
                                            <div style="margin-bottom: 8px;"><label style="font-size: 11px; opacity: 0.8;">Gender</label><div style="font-size: 15px; font-weight: bold;">${data.cardData.gender}</div></div>
                                            <div style="margin-bottom: 8px;"><label style="font-size: 11px; opacity: 0.8;">Address</label><div style="font-size: 15px; font-weight: bold;">${data.cardData.address}</div></div>
                                        </div>
                                    </div>
                                    <div style="text-align: center; margin-top: 15px; padding-top: 15px; border-top: 2px solid white; font-size: 20px; letter-spacing: 2px; font-weight: bold;">${data.cardData.voterId}</div>
                                </div>
                            `;
                        }
                        
                        addMessage(`Your ${selectedService.toUpperCase()} card is ready!${cardHtml}<div class="quick-buttons"><button onclick="downloadCardPDF()">Download as PDF</button></div>`);
                    }, 2000);
                }, 1000);
            } else {
                addMessage(data.message || 'Application not found. Please check your ID and try again.');
            }
        }, 1500);
        
    } catch (error) {
        hideTyping();
        addMessage("Sorry, I couldn't generate your card. Please try again.");
    }
}

// Download card as PDF
function downloadCardPDF() {
    const element = document.getElementById('cardPreview');
    if (!element) {
        addMessage('❌ Card preview not found. Please try again.');
        return;
    }
    
    addMessage('⏳ Generating PDF...');
    
    const opt = {
        margin: 10,
        filename: `${selectedService}-demo-card.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    
    html2pdf().set(opt).from(element).save().then(() => {
        addMessage('✅ Card downloaded successfully!');
    }).catch((error) => {
        addMessage('❌ Download failed: ' + error.message);
    });
}

// Complete process
async function completeProcess() {
    showTyping();
    
    setTimeout(async () => {
        hideTyping();
        addMessage('Perfect! I have all the information needed. Let me prepare everything for submission...');
        
        showTyping();
        
        try {
            const res = await fetch(`http://127.0.0.1:8000/redirect/${sessionId}`);
            const data = await res.json();
            
            setTimeout(() => {
                hideTyping();
                addMessage(`Great! I'm now redirecting you to the ${selectedService.toUpperCase()} website where your form will be pre-filled. Just review and submit!
                    <div class="quick-buttons">
                        <button onclick="redirectToWebsite('${data.redirect_url}')">Go to Website</button>
                    </div>`);
                    
                // Store data for website
                localStorage.setItem('aiAgentData', JSON.stringify({
                    ...data.form_data,
                    service: selectedService,
                    action: selectedAction,
                    updateType: data.form_data.correctionType || data.form_data.updateType,
                    uploadedFile: data.uploaded_file
                }));
            }, 2000);
            
        } catch (error) {
            hideTyping();
            addMessage('Sorry, I encountered an error preparing the redirect.');
        }
    }, 1000);
}

// Redirect to website
function redirectToWebsite(url) {
    addMessage('Taking me to the website now.', true);
    addMessage('Perfect! Opening the website for you. Your form should be pre-filled. Thank you for using our AI assistant! 🎉');
    
    setTimeout(() => {
        window.open(url, '_blank');
    }, 1000);
}

// Format field name
function formatFieldName(field) {
    return field.replace(/([A-Z])/g, ' $1')
               .replace(/^./, str => str.toUpperCase())
               .replace(/\b\w/g, l => l.toUpperCase());
}

// Enter key support
document.addEventListener('DOMContentLoaded', function() {
    document.getElementById('userInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            sendMessage();
        }
    });
});