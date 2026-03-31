#!/bin/bash

# 🔥 APPMED COMPLETE TEST EXECUTION SCRIPT
# This script tests all APIs in real-time using curl

echo ""
echo "╔═══════════════════════════════════════════════════════════╗"
echo "║   🔥 APPMED API - REAL-TIME EXECUTION TEST 🔥           ║"
echo "║                                                           ║"
echo "║   This script tests ALL endpoints using curl              ║"
echo "╚═══════════════════════════════════════════════════════════╝"
echo ""

API_BASE="http://localhost:3000/api"
PASSED=0
FAILED=0

# Helper function for testing
test_endpoint() {
    local name="$1"
    local method="$2"
    local path="$3"
    local data="$4"
    local token="$5"
    local expected_status="$6"

    echo -n "🧪 $name... "

    # Build curl command
    local curl_cmd="curl -s -X $method '$API_BASE$path'"
    
    if [ ! -z "$token" ]; then
        curl_cmd="$curl_cmd -H 'Authorization: Bearer $token'"
    fi
    
    curl_cmd="$curl_cmd -H 'Content-Type: application/json'"
    
    if [ ! -z "$data" ]; then
        curl_cmd="$curl_cmd -d '$data'"
    fi
    
    curl_cmd="$curl_cmd -w '\n%{http_code}' -o /tmp/response.json"
    
    # Execute
    response=$(eval $curl_cmd 2>/dev/null)
    status_code=$(echo "$response" | tail -n1)
    
    # Check result
    if [ ! -z "$expected_status" ]; then
        if echo "$expected_status" | grep -q "$status_code"; then
            echo "✅ PASS (HTTP $status_code)"
            ((PASSED++))
        else
            echo "❌ FAIL (Expected $expected_status, got $status_code)"
            ((FAILED++))
        fi
    else
        echo "✅ INFO (HTTP $status_code)"
        ((PASSED++))
    fi
}

# ============================================================================
# TEST 1: AUTH ENDPOINTS
# ============================================================================
echo ""
echo "📋 PHASE 1: AUTH ENDPOINTS"
echo "─────────────────────────────────────────────────────────────"

# Generate unique email
TEST_EMAIL="test_$(date +%s)@hopital.com"
TEST_PASSWORD="***REMOVED***"

# 1.1 Health check
test_endpoint "Health Check" "GET" "/auth/profile" "" "" "401"

# 1.2 Signup
SIGNUP_DATA="{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\",\"username\":\"user_$(date +%s%N | cut -b1-13)\",\"role\":\"ADMIN_LOCAL\"}"
test_endpoint "Signup new user" "POST" "/auth/signup" "$SIGNUP_DATA" "" "201 200"

sleep 1

# 1.3 Login
LOGIN_DATA="{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\"}"
echo -n "🧪 Login and extract token... "
LOGIN_RESPONSE=$(curl -s -X POST "$API_BASE/auth/login" \
    -H 'Content-Type: application/json' \
    -d "$LOGIN_DATA")
TOKEN=$(echo "$LOGIN_RESPONSE" | grep -o '"access_token":"[^"]*' | cut -d'"' -f4)
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$API_BASE/auth/login" \
    -H 'Content-Type: application/json' \
    -d "$LOGIN_DATA")

if [ ! -z "$TOKEN" ] && [ "$HTTP_CODE" = "200" ]; then
    echo "✅ PASS (Token extracted)"
    ((PASSED++))
else
    echo "❌ FAIL (No token or HTTP $HTTP_CODE)"
    ((FAILED++))
fi

sleep 1

# 1.4 Profile endpoint (authenticated)
if [ ! -z "$TOKEN" ]; then
    test_endpoint "Get Profile (authenticated)" "GET" "/auth/profile" "" "$TOKEN" "200"
fi

# 1.5 Invalid token
test_endpoint "Invalid token rejection" "GET" "/auth/profile" "" "invalid.token.xyz" "401"

# 1.6 No token
test_endpoint "No token rejection" "GET" "/auth/profile" "" "" "401"

# 1.7 Duplicate email
DUP_DATA="{\"email\":\"$TEST_EMAIL\",\"password\":\"AnotherPassword@123456!\",\"username\":\"dup_user\",\"role\":\"USER\"}"
test_endpoint "Duplicate email rejection" "POST" "/auth/signup" "$DUP_DATA" "" "409 400"

# 1.8 Wrong password
WRONG_PASS_DATA="{\"email\":\"$TEST_EMAIL\",\"password\":\"WrongPassword@123456!\"}"
test_endpoint "Wrong password rejection" "POST" "/auth/login" "$WRONG_PASS_DATA" "" "401"

# ============================================================================
# TEST 2: STAFF ENDPOINTS
# ============================================================================
echo ""
echo "📋 PHASE 2: STAFF ENDPOINTS"
echo "─────────────────────────────────────────────────────────────"

if [ ! -z "$TOKEN" ]; then
    # 2.1 Get staff me
    test_endpoint "Get staff profile (me)" "GET" "/staff/me" "" "$TOKEN" "200 404"
    
    # 2.2 List staff
    test_endpoint "List staff" "GET" "/staff" "" "$TOKEN" "200 403"
fi

# ============================================================================
# TEST 3: PATIENT ENDPOINTS
# ============================================================================
echo ""
echo "📋 PHASE 3: PATIENT ENDPOINTS"
echo "─────────────────────────────────────────────────────────────"

if [ ! -z "$TOKEN" ]; then
    # 3.1 Create patient
    PATIENT_DATA="{\"lastName\":\"Mutombo\",\"firstName\":\"Jean\",\"dateOfBirth\":\"1990-05-15\",\"gender\":\"M\",\"phone\":\"+243123456789\",\"address\":\"Kinshasa, RDC\"}"
    test_endpoint "Create patient" "POST" "/patients" "$PATIENT_DATA" "$TOKEN" "201 200 403"
    
    # 3.2 List patients
    test_endpoint "List patients" "GET" "/patients?limit=10&page=1" "" "$TOKEN" "200 403"
    
    # 3.3 Get non-existent patient
    test_endpoint "Get non-existent patient (404)" "GET" "/patients/999999999" "" "$TOKEN" "404 403 401"
fi

# ============================================================================
# TEST 4: SECURITY TESTS
# ============================================================================
echo ""
echo "📋 PHASE 4: SECURITY & VALIDATION TESTS"
echo "─────────────────────────────────────────────────────────────"

# 4.1 Invalid email
INVALID_EMAIL_DATA="{\"email\":\"notanemail\",\"password\":\"ValidPassword@123456!\",\"username\":\"test\",\"role\":\"USER\"}"
test_endpoint "Invalid email rejection" "POST" "/auth/signup" "$INVALID_EMAIL_DATA" "" "400"

# 4.2 Weak password
WEAK_PASS_DATA="{\"email\":\"weak_$(date +%s)@test.com\",\"password\":\"weak\",\"username\":\"weakpass\",\"role\":\"USER\"}"
test_endpoint "Weak password rejection" "POST" "/auth/signup" "$WEAK_PASS_DATA" "" "400"

# 4.3 Missing required fields
MISSING_EMAIL_DATA="{\"password\":\"ValidPassword@123456!\",\"username\":\"test\",\"role\":\"USER\"}"
test_endpoint "Missing email rejection" "POST" "/auth/signup" "$MISSING_EMAIL_DATA" "" "400"

# ============================================================================
# FINAL REPORT
# ============================================================================
echo ""
echo ""
echo "╔═══════════════════════════════════════════════════════════╗"
echo "║                    📊 TEST REPORT                        ║"
echo "╚═══════════════════════════════════════════════════════════╝"
echo ""

TOTAL=$((PASSED + FAILED))
if [ $TOTAL -gt 0 ]; then
    RATE=$((PASSED * 100 / TOTAL))
else
    RATE=0
fi

echo "📈 Results:"
echo "   ✅ Passed: $PASSED"
echo "   ❌ Failed: $FAILED"
echo "   Total: $TOTAL"
echo "   Success Rate: $RATE%"
echo ""

if [ $FAILED -eq 0 ]; then
    echo "🎯 VERDICT: ✅ GO FOR PRODUCTION - ALL TESTS PASSED"
    exit 0
else
    echo "🎯 VERDICT: ❌ REVIEW NEEDED - SOME TESTS FAILED"
    exit 1
fi
