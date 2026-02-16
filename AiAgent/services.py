SERVICES = {
    "pan": {
        "redirect_urls": {
            "apply": "file:///c:/Users/S.D.N/Music/e-gov/PAN_WEB/frontend/pan-indian-nri.html",
            "track": "file:///c:/Users/S.D.N/Music/e-gov/PAN_WEB/frontend/track-pan.html",
            "update": "file:///c:/Users/S.D.N/Music/e-gov/PAN_WEB/frontend/change-correction-pan.html"
        },
        "required_documents": {
            "apply": ["Proof of Identity", "Proof of DOB"],
            "track": [],
            "update": ["Supporting Documents"]
        },
        "schemas": {
            "apply": {
                "name": "",
                "dob": "",
                "citizenship": "Indian",
                "mobile": "",
                "email": "",
                "address": ""
            },
            "track": {
                "applicationId": ""
            },
            "update": {
                "pan": "",
                "correctionType": "",
                "oldFirstName": "",
                "oldLastName": "",
                "newFirstName": "",
                "newLastName": "",
                "oldDob": "",
                "newDob": "",
                "oldAddress": "",
                "newAddress": "",
                "oldSignature": "",
                "newSignature": "",
                "mobile": "",
                "email": ""
            }
        }
    },
    "aadhaar": {
        "redirect_urls": {
            "apply": "file:///c:/Users/S.D.N/Music/e-gov/aadhar/frontend/pages/apply-aadhaar.html",
            "track": "file:///c:/Users/S.D.N/Music/e-gov/aadhar/frontend/pages/status.html",
            "update": "file:///c:/Users/S.D.N/Music/e-gov/aadhar/frontend/pages/update-aadhaar.html"
        },
        "required_documents": {
            "apply": ["Proof Document"],
            "track": [],
            "update": ["Supporting Documents"]
        },
        "schemas": {
            "apply": {
                "firstName": "",
                "lastName": "",
                "dob": "",
                "gender": "",
                "phone": "",
                "address": ""
            },
            "track": {
                "applicationId": ""
            },
            "update": {
                "aadhaarNumber": "",
                "updateType": "",
                "fullname": "",
                "dob": "",
                "gender": "",
                "address": "",
                "city": "",
                "state": "",
                "pincode": "",
                "mobile": "",
                "email": "",
                "otherDetails": ""
            }
        }
    },
    "voter": {
        "redirect_urls": {
            "apply": "file:///c:/Users/S.D.N/Music/e-gov/voter id/Frontend/voter.html",
            "track": "file:///c:/Users/S.D.N/Music/e-gov/voter id/Frontend/voter.html",
            "update": "file:///c:/Users/S.D.N/Music/e-gov/voter id/Frontend/voter.html"
        },
        "required_documents": {
            "apply": ["Aadhaar Card"],
            "track": [],
            "update": []
        },
        "schemas": {
            "apply": {
                "name": "",
                "dob": "",
                "gender": "",
                "parentName": "",
                "mobile": "",
                "email": "",
                "address": "",
                "state": "",
                "district": "",
                "pincode": ""
            },
            "track": {
                "applicationId": ""
            },
            "update": {
                "voterId": "",
                "updateType": "",
                "oldValue": "",
                "newValue": ""
            }
        }
    }
}
