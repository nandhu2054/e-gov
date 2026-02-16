from fastapi import FastAPI, UploadFile, Form, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uuid, os
import httpx

from extractor import extract_from_document
from services import SERVICES

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs("uploads", exist_ok=True)

@app.get("/uploads/{filename}")
def get_uploaded_file(filename: str):
    file_path = f"uploads/{filename}"
    if os.path.exists(file_path):
        return FileResponse(file_path)
    raise HTTPException(404, "File not found")

# Simple in-memory storage
SESSION_STATE = {}

class UserInput(BaseModel):
    session_id: str
    field: str
    value: str

class ActionInput(BaseModel):
    session_id: str
    action: str  # apply, track, update

class UpdateTypeInput(BaseModel):
    session_id: str
    update_type: str

class ChatInput(BaseModel):
    message: str

@app.post("/chat")
def general_chat(chat_input: ChatInput):
    message = chat_input.message.lower()
    
    # Simple responses for common queries
    if any(word in message for word in ['hello', 'hi', 'hey']):
        return {"response": "Hello! I'm your AI assistant for government services. I can help you with PAN, Aadhaar, and Voter ID services. What would you like to do today?"}
    
    if any(word in message for word in ['help', 'what can you do']):
        return {"response": "I can help you with:\n• Apply for new PAN/Aadhaar/Voter ID\n• Track your application status\n• Update/correct existing documents\n\nWhich service would you like help with?"}
    
    if 'pan' in message:
        return {"response": "I can help you with PAN card services - apply, track, or update. Would you like to start with PAN services?"}
    
    if 'aadhaar' in message or 'aadhar' in message:
        return {"response": "I can help you with Aadhaar card services - apply, track, or update. Would you like to start with Aadhaar services?"}
    
    if 'voter' in message:
        return {"response": "I can help you with Voter ID services - apply, track, or update. Would you like to start with Voter ID services?"}
    
    if any(word in message for word in ['thank', 'thanks']):
        return {"response": "You're welcome! Is there anything else I can help you with regarding government services?"}
    
    # Default response
    return {"response": "I'm here to help with government services like PAN, Aadhaar, and Voter ID. You can apply for new documents, track applications, or update existing ones. What would you like to do?"}

@app.post("/start")
def start(service: str):
    if service not in SERVICES:
        raise HTTPException(400, "Invalid service")
    
    session_id = str(uuid.uuid4())
    SESSION_STATE[session_id] = {
        "service": service,
        "form_data": {},
        "missing_fields": [],
        "stage": "action_selection",
        "session_id": session_id,
        "action": None
    }

    return {
        "message": f"What would you like to do with {service.upper()}?",
        "session_id": session_id,
        "stage": "action_selection",
        "actions": ["apply", "track", "update"]
    }

@app.post("/select-action")
def select_action(action_input: ActionInput):
    if action_input.session_id not in SESSION_STATE:
        raise HTTPException(400, "Invalid session")
    
    state = SESSION_STATE[action_input.session_id]
    state["action"] = action_input.action
    
    service = state["service"]
    action = action_input.action
    
    if action == "update":
        # For updates, ask what they want to update first
        state["stage"] = "select_update_type"
        
        if service == "pan":
            return {
                "message": "What would you like to correct in your PAN?",
                "stage": "select_update_type",
                "update_options": ["name", "dob", "address", "signature"]
            }
        elif service == "aadhaar":
            return {
                "message": "What would you like to update in your Aadhaar?",
                "stage": "select_update_type", 
                "update_options": ["name", "address", "dob", "gender", "mobile", "email", "other"]
            }
        elif service == "voter":
            return {
                "message": "What would you like to update in your Voter ID?",
                "stage": "select_update_type",
                "update_options": ["name", "address", "dob"]
            }
    
    # Set schema based on action
    state["form_data"] = SERVICES[service]["schemas"][action].copy()
    
    # Get required documents for this action
    required_docs = SERVICES[service]["required_documents"][action]
    
    if required_docs:
        state["stage"] = "document_upload"
        return {
            "message": f"Please upload required documents for {service.upper()} {action}: {', '.join(required_docs)}",
            "stage": "document_upload"
        }
    else:
        # No documents needed (like tracking), go directly to form
        state["stage"] = "collecting_info"
        missing_fields = [k for k, v in state["form_data"].items() if not v]
        state["missing_fields"] = missing_fields
        
        return {
            "message": f"Please provide the following information for {action}:",
            "missing_fields": missing_fields,
            "stage": "collecting_info"
        }

@app.post("/select-update-type")
def select_update_type(update_input: UpdateTypeInput):
    if update_input.session_id not in SESSION_STATE:
        raise HTTPException(400, "Invalid session")
    
    state = SESSION_STATE[update_input.session_id]
    service = state["service"]
    update_type = update_input.update_type
    
    # Store the update type for later use
    state["update_type"] = update_type
    
    # Create minimal schema based on update type
    base_schema = {}
    
    if service == "pan":
        base_schema["pan"] = ""
        base_schema["correctionType"] = update_type
        base_schema["mobile"] = ""
        base_schema["email"] = ""
        
        if update_type == "name":
            base_schema.update({"oldFirstName": "", "oldLastName": "", "newFirstName": "", "newLastName": ""})
        elif update_type == "dob":
            base_schema.update({"oldDob": "", "newDob": ""})
        elif update_type == "address":
            base_schema.update({"oldAddress": "", "newAddress": ""})
        elif update_type == "signature":
            base_schema.update({"oldSignature": "", "newSignature": ""})
            
    elif service == "aadhaar":
        base_schema["aadhaarNumber"] = ""
        base_schema["updateType"] = update_type
        
        if update_type == "name":
            base_schema["fullname"] = ""
        elif update_type == "address":
            base_schema.update({"address": "", "city": "", "state": "", "pincode": ""})
        elif update_type == "dob":
            base_schema["dob"] = ""
        elif update_type == "gender":
            base_schema["gender"] = ""
        elif update_type == "mobile":
            base_schema["mobile"] = ""
        elif update_type == "email":
            base_schema["email"] = ""
        elif update_type == "other":
            base_schema["otherDetails"] = ""
            
    elif service == "voter":
        base_schema["voterId"] = ""
        base_schema["updateType"] = update_type
        base_schema["oldValue"] = ""
        base_schema["newValue"] = ""
    
    state["form_data"] = base_schema
    state["stage"] = "document_upload"
    
    required_docs = SERVICES[service]["required_documents"]["update"]
    
    return {
        "message": f"Please upload required documents for {update_type} correction: {', '.join(required_docs)}",
        "stage": "document_upload"
    }

@app.post("/upload")
def upload(session_id: str = Form(...), file: UploadFile = Form(...)):
    if session_id not in SESSION_STATE:
        raise HTTPException(400, "Invalid session")
    
    file_path = f"uploads/{file.filename}"
    with open(file_path, "wb") as f:
        f.write(file.file.read())

    state = SESSION_STATE[session_id]
    
    # Store file info for website
    state["uploaded_file"] = {
        "filename": file.filename,
        "path": file_path
    }
    
    # Extract data from document
    extracted = extract_from_document(file_path)
    
    # Merge extracted data with form schema
    extracted_fields = []
    for key in state["form_data"]:
        if extracted.get(key):
            state["form_data"][key] = extracted[key]
            extracted_fields.append(key)
    
    # Find missing fields
    state["missing_fields"] = [k for k, v in state["form_data"].items() if not v]
    
    # Show what was extracted
    extracted_msg = f"Document processed successfully!\n\nExtracted information:\n"
    for field in extracted_fields:
        extracted_msg += f"• {field.title()}: {state['form_data'][field]}\n"
    
    if state["missing_fields"]:
        extracted_msg += f"\nMissing information needed:\n"
        for field in state["missing_fields"]:
            extracted_msg += f"• {field.title()}\n"
        
        return {
            "message": extracted_msg,
            "extracted_data": {k: v for k, v in state["form_data"].items() if v},
            "missing_fields": state["missing_fields"],
            "stage": "collecting_info"
        }
    
    return {
        "message": extracted_msg + "\nAll required information is available! Ready to proceed.",
        "extracted_data": state["form_data"],
        "ready_to_redirect": True,
        "stage": "ready_for_redirect"
    }

@app.post("/update-extracted")
def update_extracted(request: dict):
    session_id = request.get("session_id")
    updated_data = request.get("updated_data")
    
    if session_id not in SESSION_STATE:
        raise HTTPException(400, "Invalid session")
    
    state = SESSION_STATE[session_id]
    
    # Update form data with edited values
    for key, value in updated_data.items():
        if key in state["form_data"]:
            state["form_data"][key] = value
    
    # Find missing fields
    missing_fields = [k for k, v in state["form_data"].items() if not v]
    state["missing_fields"] = missing_fields
    
    if missing_fields:
        return {
            "missing_fields": missing_fields,
            "message": f"Please provide: {', '.join(missing_fields)}"
        }
    else:
        return {
            "form_data": state["form_data"],
            "message": "All information complete! Ready to proceed."
        }

@app.post("/track-application")
async def track_application(request: dict):
    session_id = request.get("session_id")
    application_id = request.get("application_id")
    
    if session_id not in SESSION_STATE:
        raise HTTPException(400, "Invalid session")
    
    state = SESSION_STATE[session_id]
    service = state["service"]
    
    try:
        async with httpx.AsyncClient() as client:
            if service == "pan":
                url = "http://localhost:5000/api/pan/track"
                payload = {"applicationId": application_id}
            elif service == "aadhaar":
                url = "http://localhost:3000/api/aadhaar/status"
                payload = {"applicationId": application_id}
            elif service == "voter":
                url = f"http://localhost:4000/api/admin/track/{application_id}"
                payload = None
            else:
                raise HTTPException(400, "Unsupported service")
            
            if payload:
                response = await client.post(url, json=payload)
            else:
                response = await client.get(url)
            
            if response.status_code == 200:
                data = response.json()

                if service == "aadhaar" and (data.get("success") is False or data.get("message") == "Application not found"):
                    return {"found": False, "message": data.get("message", "Application not found")}

                if service == "pan":
                    return {
                        "found": True,
                        "application_id": data.get("id", application_id),
                        "service": service.upper(),
                        "status": data.get("status", "Unknown"),
                        "submitted_date": data.get("submittedOn", "2024-01-15"),
                        "applicant_name": data.get("applicantName", "N/A")
                    }
                elif service == "aadhaar":
                    return {
                        "found": True,
                        "application_id": data.get("id", application_id),
                        "service": service.upper(),
                        "type": data.get("type", "application"),
                        "status": data.get("status", "Unknown"),
                        "submitted_date": data.get("submittedOn", "2024-01-15"),
                        "applicant_name": data.get("name", "N/A")
                    }
                elif service == "voter":
                    return {
                        "found": True,
                        "application_id": data.get("applicationId", application_id),
                        "service": service.upper(),
                        "status": data.get("status", "Unknown"),
                        "submitted_date": data.get("createdAt", "2024-01-15"),
                        "applicant_name": data.get("name", "N/A")
                    }
            else:
                return {"found": False, "message": "Application not found"}
    except Exception as e:
        return {"found": False, "message": f"Error: {str(e)}"}

@app.post("/download-card")
async def download_card(request: dict):
    session_id = request.get("session_id")
    application_id = request.get("application_id")
    service = request.get("service")
    
    if session_id not in SESSION_STATE:
        raise HTTPException(400, "Invalid session")
    
    try:
        async with httpx.AsyncClient() as client:
            if service == "aadhaar":
                response = await client.post("http://localhost:3000/api/aadhaar/status", json={"enrollmentId": application_id})
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get("success"):
                        if data.get('status') != 'Approved':
                            return {"success": False, "message": f"Application status: {data.get('status')}. Card download is only available for approved applications."}
                        card_data = {
                            "name": f"{data.get('firstName', '')} {data.get('lastName', '')}",
                            "fatherName": data.get('fatherName', ''),
                            "dob": data.get('dob', ''),
                            "gender": data.get('gender', ''),
                            "address": data.get('address', ''),
                            "aadhaarNumber": application_id,
                            "photoPath": data.get('photoPath', '')
                        }
                        return {"success": True, "cardData": card_data}
                
                return {"success": False, "message": "Application not found"}
            
            elif service == "pan":
                response = await client.post("http://localhost:5000/api/pan/track", json={"applicationId": application_id})
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get('status') != 'APPROVED':
                        return {"success": False, "message": f"Application status: {data.get('status')}. Card download is only available for approved applications."}
                    card_data = {
                        "name": data.get('applicantName', ''),
                        "fatherName": data.get('fatherName', ''),
                        "dob": data.get('dob', ''),
                        "panNumber": application_id
                    }
                    return {"success": True, "cardData": card_data}
                
                return {"success": False, "message": "Application not found"}
            
            elif service == "voter":
                response = await client.get(f"http://localhost:4000/api/admin/track/{application_id}")
                
                if response.status_code == 200:
                    data = response.json()
                    if data.get('status') != 'Approved':
                        return {"success": False, "message": f"Application status: {data.get('status')}. Card download is only available for approved applications."}
                    card_data = {
                        "name": data.get('name', ''),
                        "relationName": data.get('parentName', ''),
                        "dob": data.get('dob', ''),
                        "gender": data.get('gender', ''),
                        "address": data.get('address', ''),
                        "voterId": application_id
                    }
                    return {"success": True, "cardData": card_data}
                
                return {"success": False, "message": "Application not found"}
            
            return {"success": False, "message": "Invalid service"}
            
    except Exception as e:
        return {"success": False, "message": f"Error: {str(e)}"}

@app.post("/provide-info")
def provide_info(user_input: UserInput):
    if user_input.session_id not in SESSION_STATE:
        raise HTTPException(400, "Invalid session")
    
    state = SESSION_STATE[user_input.session_id]
    state["form_data"][user_input.field] = user_input.value
    
    if user_input.field in state["missing_fields"]:
        state["missing_fields"].remove(user_input.field)
    
    if not state["missing_fields"]:
        return {
            "message": "All information collected! Ready to proceed to website.",
            "complete_data": state["form_data"],
            "ready_to_redirect": True,
            "stage": "ready_for_redirect"
        }
    
    return {
        "message": f"Information updated. Still need: {', '.join(state['missing_fields'])}",
        "missing_fields": state["missing_fields"],
        "stage": "collecting_info"
    }
@app.get("/redirect/{session_id}")
def get_redirect(session_id: str):
    if session_id not in SESSION_STATE:
        raise HTTPException(400, "Invalid session")
    
    state = SESSION_STATE[session_id]
    service = state["service"]
    action = state["action"]
    
    redirect_url = SERVICES[service]["redirect_urls"][action]
    
    return {
        "redirect_url": redirect_url,
        "form_data": state["form_data"],
        "uploaded_file": state.get("uploaded_file"),
        "action": action,
        "service": service,
        "message": f"Redirecting to {service.upper()} website for {action} operation."
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)