/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import {
  createConnection,
  createPaymentTransaction,
  signAndSendTransaction,
  confirmTransaction,
} from "../x402-sdk";
import { z } from "zod";

/**
 * MCP Payment Handler for x402 Solana Payments
 * Provides a tool to make USDC payments and return payment proof for checkout finalization
 */

let mcpPaymentInstance: any = null;

/**
 * Initialize MCP Payment Server with tools
 */
async function initializeMCPPaymentServer(): Promise<any> {
  if (mcpPaymentInstance) {
    return mcpPaymentInstance;
  }

  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");

  const server = new McpServer({
    name: "x402-payment-agent",
    version: "1.0.0",
  });

  // Register make_usdc_payment tool
  server.tool(
    "make_usdc_payment",
    "Create a USDC payment transaction on Solana and return payment proof",
    {
      recipientAddress: z
        .string()
        .describe("Solana wallet address to send USDC to"),
      amountMicroUsdc: z
        .string()
        .describe("Amount in micro USDC (1 USDC = 1,000,000 micro USDC)"),
      network: z
        .string()
        .default("devnet")
        .describe("Solana network (devnet or mainnet-beta)"),
      memo: z
        .string()
        .optional()
        .describe("Optional memo to include in transaction"),
    },
    async (args) => {
      return await handleMakeUsdcPayment(args as any);
    }
  );

  mcpPaymentInstance = server;
  return server;
}

/**
 * Handle MCP requests via HTTP using JSON-RPC 2.0 protocol
 */
export async function handleMCPPaymentRequest(req: Request, res: Response) {
  const requestId = `mcp_payment_${Date.now()}_${Math.random()
    .toString(36)
    .substring(7)}`;
  const startTime = Date.now();

  console.log(`\n${"=".repeat(80)}`);
  console.log(`[${requestId}] 💳 MCP Payment Request Received (JSON-RPC 2.0)`);
  console.log(`[${requestId}] Method: ${req.method}`);
  console.log(`[${requestId}] URL: ${req.url}`);
  console.log(`${"=".repeat(80)}`);

  try {
    const body = req.body;
    console.log(`[${requestId}] 📨 Request body:`, JSON.stringify(body, null, 2));

    // Initialize MCP server
    console.log(`[${requestId}] 📌 Initializing MCP payment server...`);
    const server = await initializeMCPPaymentServer();
    console.log(`[${requestId}] ✓ MCP payment server ready`);

    // Handle JSON-RPC 2.0 request
    console.log(`[${requestId}] ⚙️  Processing JSON-RPC request...`);
    const jsonRpcRequest = body;
    const method = jsonRpcRequest.method;
    const params = jsonRpcRequest.params || {};
    const id = jsonRpcRequest.id;

    console.log(`[${requestId}] 🔧 Method: ${method}`);
    console.log(`[${requestId}] 📝 Params:`, JSON.stringify(params, null, 2));

    let jsonRpcResponse: any;

    // Handle different JSON-RPC methods
    if (method === "initialize") {
      console.log(`[${requestId}] 🔌 Handling initialize request...`);
      jsonRpcResponse = {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-06-18",
          capabilities: {
            tools: {},
            resources: { subscribe: false },
            prompts: {},
          },
          serverInfo: {
            name: "x402-payment-agent",
            version: "1.0.0",
          },
        },
      };
      console.log(`[${requestId}] ✅ Initialize response prepared`);
    } else if (method === "tools/list") {
      console.log(`[${requestId}] 🔧 Handling tools/list request...`);
      const tools = [
        {
          name: "make_usdc_payment",
          description:
            "Create a USDC payment transaction on Solana and return payment proof",
          inputSchema: {
            type: "object",
            properties: {
              recipientAddress: {
                type: "string",
                description: "Solana wallet address to send USDC to",
              },
              amountMicroUsdc: {
                type: "string",
                description:
                  "Amount in micro USDC (1 USDC = 1,000,000 micro USDC)",
              },
              network: {
                type: "string",
                description: "Solana network (devnet or mainnet-beta)",
                default: "devnet",
              },
              memo: {
                type: "string",
                description: "Optional memo to include in transaction",
              },
            },
            required: ["recipientAddress", "amountMicroUsdc"],
          },
        },
      ];

      jsonRpcResponse = {
        jsonrpc: "2.0",
        id,
        result: { tools },
      };
      console.log(`[${requestId}] ✅ Tools list prepared (${tools.length} tools)`);
    } else if (method === "tools/call") {
      console.log(`[${requestId}] 🔨 Handling tools/call request...`);
      const toolName = params.name;
      const toolArgs = params.arguments || {};

      console.log(`[${requestId}] 📝 Tool name: ${toolName}`);
      console.log(`[${requestId}] 📋 Tool arguments:`, JSON.stringify(toolArgs, null, 2));

      let toolResult;
      switch (toolName) {
        case "make_usdc_payment":
          console.log(`[${requestId}] → Calling handleMakeUsdcPayment...`);
          toolResult = await handleMakeUsdcPayment(toolArgs);
          break;
        default:
          throw new Error(`Unknown tool: ${toolName}`);
      }

      console.log(`[${requestId}] ✅ Tool execution completed`);
      console.log(`[${requestId}] 📊 Tool result:`, JSON.stringify(toolResult, null, 2));

      jsonRpcResponse = {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(toolResult, null, 2),
            },
          ],
        },
      };

      console.log(`[${requestId}] 📨 JSON-RPC Response:`, JSON.stringify(jsonRpcResponse, null, 2));
    } else {
      console.error(`[${requestId}] ❌ Unknown JSON-RPC method: ${method}`);
      jsonRpcResponse = {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32601,
          message: `Method not found: ${method}`,
        },
      };
    }

    const duration = Date.now() - startTime;
    console.log(`[${requestId}] 📤 Sending JSON-RPC response...`);
    console.log(`[${requestId}] ⏱️  Request completed in ${duration}ms`);
    console.log(`[${requestId}] ${"=".repeat(76)}\n`);

    return res.status(200).json(jsonRpcResponse);
  } catch (error: any) {
    const duration = Date.now() - startTime;
    console.error(`[${requestId}] ❌ Request processing failed`);
    console.error(`[${requestId}] Error type:`, error?.constructor?.name);
    console.error(`[${requestId}] Error message:`, error?.message);
    console.error(`[${requestId}] Stack:`, error?.stack);
    console.log(`[${requestId}] ⏱️  Request failed after ${duration}ms`);
    console.log(`[${requestId}] ${"=".repeat(76)}\n`);

    return res.status(200).json({
      jsonrpc: "2.0",
      id: req.body?.id || null,
      error: {
        code: -32603,
        message: "Internal server error",
        data: error.message,
      },
    });
  }
}

/**
 * Handler: Make USDC Payment
 */
async function handleMakeUsdcPayment(args: any): Promise<any> {
  console.log(`[handleMakeUsdcPayment] 💳 Starting payment handler...`);

  const { recipientAddress, amountMicroUsdc, network = "devnet", memo } = args;

  if (!recipientAddress) {
    throw new Error("Missing required parameter: recipientAddress");
  }
  if (!amountMicroUsdc) {
    throw new Error("Missing required parameter: amountMicroUsdc");
  }

  try {
    // Get wallet from environment
    const walletSecretKey = process.env.WALLET_SECRET_KEY;
    if (!walletSecretKey) {
      throw new Error("WALLET_SECRET_KEY environment variable not set");
    }

    console.log(`[handleMakeUsdcPayment] 🔑 Loading wallet from secret key...`);
    const wallet = Keypair.fromSecretKey(bs58.decode(walletSecretKey));
    console.log(`[handleMakeUsdcPayment] ✓ Wallet loaded: ${wallet.publicKey.toString()}`);

    // Create Solana connection
    console.log(`[handleMakeUsdcPayment] 🌐 Creating Solana connection (${network})...`);
    const connection = createConnection(network as any);
    console.log(`[handleMakeUsdcPayment] ✓ Connected to ${network}`);

    // Create payment transaction
    console.log(`[handleMakeUsdcPayment] 📝 Creating payment transaction...`);
    console.log(`[handleMakeUsdcPayment]   - Recipient: ${recipientAddress}`);
    console.log(`[handleMakeUsdcPayment]   - Amount (micro USDC): ${amountMicroUsdc}`);
    console.log(`[handleMakeUsdcPayment]   - Memo: ${memo || "none"}`);

    const paymentReq = {
      scheme: "x402",
      network: network as any,
      amount: amountMicroUsdc,
      token: "USDC",
      recipient: recipientAddress,
      memo: memo || `x402-payment-${Date.now()}`,
      requestId: `payment_${Date.now()}`,
    };

    const transaction = await createPaymentTransaction(
      connection,
      wallet.publicKey,
      paymentReq as any
    );
    console.log(`[handleMakeUsdcPayment] ✓ Transaction created`);

    // Sign and send transaction
    console.log(`[handleMakeUsdcPayment] 🔐 Signing and sending transaction...`);
    const signature = await signAndSendTransaction(connection, transaction, wallet);
    console.log(`[handleMakeUsdcPayment] ✓ Transaction sent: ${signature}`);

    // Confirm transaction
    console.log(`[handleMakeUsdcPayment] ⏳ Waiting for confirmation...`);
    const confirmed = await confirmTransaction(connection, signature, "confirmed");

    if (!confirmed) {
      throw new Error("Transaction failed to confirm");
    }
    console.log(`[handleMakeUsdcPayment] ✅ Transaction confirmed on-chain`);

    // Create payment proof for checkout finalization
    const paymentProof = {
      signature,
      network,
      timestamp: Date.now(),
    };

    const response = {
      success: true,
      paymentProof,
      details: {
        transactionSignature: signature,
        recipientAddress,
        amountMicroUsdc,
        network,
        confirmedAt: new Date().toISOString(),
        message: `Payment of ${amountMicroUsdc} micro USDC sent to ${recipientAddress}. Use the paymentProof to finalize checkout.`,
      },
    };

    console.log(`[handleMakeUsdcPayment] 📤 Returning payment proof:`, JSON.stringify(response, null, 2));
    return response;
  } catch (err: any) {
    console.error(`[handleMakeUsdcPayment] ❌ Payment failed:`, err.message);
    console.error(`[handleMakeUsdcPayment] Stack:`, err.stack);
    return {
      success: false,
      error: err.message,
      details: {
        message: "Payment failed. Make sure wallet has sufficient USDC balance.",
      },
    };
  }
}
