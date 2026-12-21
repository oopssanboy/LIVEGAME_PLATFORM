using System;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using NativeWebSocket;
using UnityEngine;
using ProvinceWar.Core.Models;

namespace ProvinceWar.Core
{
    /// <summary>
    /// WebSocket client kết nối đến Game Gateway.
    /// Nhận events và dispatch đến MatchStateManager.
    /// </summary>
    public class GatewayClient : MonoBehaviour
    {
        [Header("Connection Settings")]
        [SerializeField] private string gatewayUrl = "ws://localhost:8765";
        [SerializeField] private string sessionId = "";
        [SerializeField] private ClientRole role = ClientRole.Unity;

        private WebSocket websocket;
        private bool isConnecting = false;
        private bool isConnected = false;

        public event Action OnConnected;
        public event Action<string> OnDisconnected;
        public event Action<GatewayEvent> OnEventReceived;

        public bool IsConnected => isConnected;

        private async void Start()
        {
            // Đợi 1 giây để Unity khởi tạo xong
            await Task.Delay(1000);
            await Connect();
        }

        public async Task Connect()
        {
            if (isConnecting || isConnected)
            {
                Debug.LogWarning("[GatewayClient] Already connecting or connected");
                return;
            }

            if (string.IsNullOrEmpty(sessionId))
            {
                Debug.LogError("[GatewayClient] Session ID is not set!");
                return;
            }

            isConnecting = true;

            string url = $"{gatewayUrl}/ws?session_id={sessionId}&role={role.ToString().ToLower()}";
            Debug.Log($"[GatewayClient] Connecting to {url}");

            websocket = new WebSocket(url);

            websocket.OnOpen += () =>
            {
                Debug.Log("[GatewayClient] Connection open!");
                isConnecting = false;
                isConnected = true;
                OnConnected?.Invoke();
            };

            websocket.OnError += (e) =>
            {
                Debug.LogError($"[GatewayClient] Error: {e}");
                isConnecting = false;
            };

            websocket.OnClose += (e) =>
            {
                Debug.Log($"[GatewayClient] Connection closed: {e}");
                isConnecting = false;
                isConnected = false;
                OnDisconnected?.Invoke(e.ToString());
            };

            websocket.OnMessage += (bytes) =>
            {
                var message = Encoding.UTF8.GetString(bytes);
                HandleMessage(message);
            };

            try
            {
                await websocket.Connect();
            }
            catch (Exception e)
            {
                Debug.LogError($"[GatewayClient] Connection failed: {e.Message}");
                isConnecting = false;
            }
        }

        private void HandleMessage(string json)
        {
            try
            {
                // Parse base event để lấy type
                var baseEvent = JsonUtility.FromJson<GatewayEvent>(json);
                
                if (baseEvent == null || string.IsNullOrEmpty(baseEvent.type))
                {
                    Debug.LogWarning($"[GatewayClient] Invalid event: {json}");
                    return;
                }

                // Dispatch event
                OnEventReceived?.Invoke(baseEvent);

                // Log để debug
                Debug.Log($"[GatewayClient] Received: {baseEvent.type}");
            }
            catch (Exception e)
            {
                Debug.LogError($"[GatewayClient] Parse error: {e.Message}\nJSON: {json}");
            }
        }

        void Update()
        {
            // NativeWebSocket requires this to dispatch messages on main thread
            #if !UNITY_WEBGL || UNITY_EDITOR
            if (websocket != null && websocket.State == WebSocketState.Open)
            {
                websocket.DispatchMessageQueue();
            }
            #endif
        }

        private async void OnApplicationQuit()
        {
            await Disconnect();
        }

        public async Task Disconnect()
        {
            if (websocket != null && websocket.State == WebSocketState.Open)
            {
                await websocket.Close();
            }
        }

        public async Task SendMessage(string message)
        {
            if (websocket != null && websocket.State == WebSocketState.Open)
            {
                await websocket.SendText(message);
            }
        }
    }

    public enum ClientRole
    {
        Unity,
        Admin,
        Viewer
    }
}