import { useEffect, useState } from "react";
import { Connection, clusterApiUrl } from "@solana/web3.js";
import {
  createNft,
  fetchDigitalAsset,
  mplTokenMetadata,
} from "@metaplex-foundation/mpl-token-metadata";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { generateSigner, percentAmount, publicKey } from "@metaplex-foundation/umi";
import { walletAdapterIdentity } from "@metaplex-foundation/umi-signer-wallet-adapters";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import "./App.css";

export default function MintNft() {
  const [wallet, setWallet] = useState<PhantomWalletAdapter | null>(null);
  const [walletAddress, setWalletAddress] = useState<string>("");
  const [status, setStatus] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [collectionAddress, setCollectionAddress] = useState<string>("");
  const [uploadedImage, setUploadedImage] = useState<string>("");
  const [polaroidImage, setPolaroidImage] = useState<string>("");

  useEffect(() => {
    const initWallet = async () => {
      const phantom = new PhantomWalletAdapter();
      setWallet(phantom);

      // Listen for wallet connection events
      phantom.on('connect', (publicKey) => {
        console.log("Wallet connected:", publicKey?.toBase58());
        setWalletAddress(publicKey?.toBase58() || "");
      });

      phantom.on('disconnect', () => {
        console.log("Wallet disconnected");
        setWalletAddress("");
        setStatus("");
      });
    };

    initWallet();
  }, []);

  const connectWallet = async () => {
    if (!wallet) {
      setStatus("Wallet adapter not initialized");
      return;
    }

    try {
      setIsLoading(true);
      setStatus("Connecting wallet...");
      await wallet.connect();

      if (wallet.publicKey) {
        setWalletAddress(wallet.publicKey.toBase58());
        setStatus("Wallet connected successfully!");
      }
    } catch (error) {
      console.error("Error connecting wallet:", error);
      setStatus(`Failed to connect wallet: ${(error as Error).message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const disconnectWallet = async () => {
    if (!wallet) return;

    try {
      await wallet.disconnect();
      setWalletAddress("");
      setStatus("Wallet disconnected");
    } catch (error) {
      console.error("Error disconnecting wallet:", error);
    }
  };

  const getExplorerLink = (type: string, address: string, cluster: string = "devnet") => {
    return `https://explorer.solana.com/${type}/${address}?cluster=${cluster}`;
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setUploadedImage(result);
      createPolaroidEffect(result);
    };
    reader.readAsDataURL(file);
  };

  const downloadPolaroid = () => {
    if (!polaroidImage) return;

    const link = document.createElement('a');
    link.href = polaroidImage;
    link.download = `polaroid-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatus("✅ Polaroid image downloaded!");
  };

  const createPolaroidEffect = (imageDataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Polaroid dimensions (classic aspect ratio)
      const polaroidWidth = 400;
      const polaroidHeight = 480;
      const borderWidth = 20;
      const bottomBorderHeight = 60;

      canvas.width = polaroidWidth;
      canvas.height = polaroidHeight;

      // Draw white background (polaroid frame)
      ctx.fillStyle = '#fafafa';
      ctx.fillRect(0, 0, polaroidWidth, polaroidHeight);

      // Calculate image dimensions to fit in frame
      const imageAreaWidth = polaroidWidth - (borderWidth * 2);
      const imageAreaHeight = polaroidHeight - borderWidth - bottomBorderHeight;

      // Calculate aspect ratio and fit image
      const scale = Math.min(
        imageAreaWidth / img.width,
        imageAreaHeight / img.height
      );
      const scaledWidth = img.width * scale;
      const scaledHeight = img.height * scale;

      // Center the image in the frame
      const x = (polaroidWidth - scaledWidth) / 2;
      const y = (polaroidHeight - bottomBorderHeight - scaledHeight) / 2;

      // Add slight shadow for depth
      ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2;

      // Draw the image
      ctx.drawImage(img, x, y, scaledWidth, scaledHeight);

      // Remove shadow for text
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;

      // Add date text at the bottom (optional)
      ctx.fillStyle = '#666';
      ctx.font = '16px Courier New';
      ctx.textAlign = 'center';
      const date = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
      ctx.fillText(date, polaroidWidth / 2, polaroidHeight - 20);

      // Convert canvas to data URL
      setPolaroidImage(canvas.toDataURL('image/png'));
      setStatus("✅ Polaroid image created!");
    };
    img.src = imageDataUrl;
  };

  const mintNFT = async () => {
    if (!wallet || !wallet.connected || !wallet.publicKey) {
      setStatus("Please connect your wallet first");
      return;
    }

    if (!collectionAddress) {
      setStatus("Please create a collection first");
      return;
    }

    try {
      setIsLoading(true);
      setStatus("Setting up connection for NFT minting...");

      // Set up connection and UMI
      const connection = new Connection(clusterApiUrl("devnet"));
      const umi = createUmi(connection.rpcEndpoint);

      // Add Metaplex plugin
      umi.use(mplTokenMetadata());

      // Use the connected Phantom wallet
      umi.use(walletAdapterIdentity(wallet));

      console.log("Creating NFT with collection:", collectionAddress);
      setStatus("Generating NFT mint address...");

      // Generate a new mint address for the NFT
      const mint = generateSigner(umi);

      setStatus("Creating NFT transaction...");

      // Create the NFT
      const transaction = createNft(umi, {
        mint,
        name: "My NFT3",
        symbol: "NFT3",
        uri: "https://raw.githubusercontent.com/solana-developers/professional-education/main/labs/sample-nft-offchain-data.json",
        sellerFeeBasisPoints: percentAmount(0),
        collection: {
          key: publicKey(collectionAddress),
          verified: false,
        },
      });

      setStatus("Sending and confirming NFT transaction...");

      // Send and confirm the transaction
      await transaction.sendAndConfirm(umi);

      setStatus("Fetching created NFT data...");

      // Fetch the created NFT data
      const createdNft = await fetchDigitalAsset(umi, mint.publicKey);

      const explorerLink = getExplorerLink(
        "address",
        createdNft.mint.publicKey,
        "devnet"
      );

      console.log(`🖼️ Created NFT! Address is ${explorerLink}`);

      setStatus(
        `✅ NFT Created! View on Explorer: ${explorerLink}`
      );
    } catch (error) {
      console.error("Error creating NFT:", error);
      setStatus(`❌ Error creating NFT: ${(error as Error).message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const mintCollection = async () => {
    if (!wallet || !wallet.connected || !wallet.publicKey) {
      setStatus("Please connect your wallet first");
      return;
    }

    try {
      setIsLoading(true);
      setStatus("Setting up connection...");

      // Set up connection and UMI
      const connection = new Connection(clusterApiUrl("devnet"));
      const umi = createUmi(connection.rpcEndpoint);

      // Add Metaplex plugin
      umi.use(mplTokenMetadata());

      // Use the connected Phantom wallet
      umi.use(walletAdapterIdentity(wallet));

      console.log("Set up Umi instance for user:", wallet.publicKey.toBase58());
      setStatus("Generating collection mint address...");

      // Generate a new mint address for the collection
      const collectionMint = generateSigner(umi);

      setStatus("Creating NFT collection transaction...");

      // Create the NFT collection
      const transaction = createNft(umi, {
        mint: collectionMint,
        name: "My Col5",
        symbol: "MCol5",
        uri: "https://raw.githubusercontent.com/solana-developers/professional-education/main/labs/sample-nft-collection-offchain-data.json",
        sellerFeeBasisPoints: percentAmount(0),
        isCollection: true,
      });

      setStatus("Sending and confirming transaction...");

      // Send and confirm the transaction
      await transaction.sendAndConfirm(umi);

      setStatus("Fetching created NFT data...");

      // Fetch the created NFT data
      const createdCollectionNft = await fetchDigitalAsset(
        umi,
        collectionMint.publicKey
      );

      const explorerLink = getExplorerLink(
        "address",
        createdCollectionNft.mint.publicKey,
        "devnet"
      );

      console.log(`Created Collection 📦! Address is ${explorerLink}`);

      // Store the collection address
      setCollectionAddress(createdCollectionNft.mint.publicKey);

      setStatus(
        `✅ Collection Created! View on Explorer: ${explorerLink}`
      );
    } catch (error) {
      console.error("Error creating NFT:", error);
      setStatus(`❌ Error creating NFT: ${(error as Error).message}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="app-container">
      <h1 className="app-title">Solana NFT Collection Minter</h1>

      <div className="wallet-section">
        {walletAddress ? (
          <div>
            <p><strong>Connected Wallet:</strong></p>
            <p className="wallet-address">{walletAddress}</p>
            <button
              onClick={disconnectWallet}
              disabled={isLoading}
              className="btn btn-disconnect"
            >
              Disconnect Wallet
            </button>
          </div>
        ) : (
          <button
            onClick={connectWallet}
            disabled={isLoading}
            className="btn btn-connect"
          >
            {isLoading ? "Connecting..." : "Connect Phantom Wallet"}
          </button>
        )}
      </div>

      {walletAddress && !collectionAddress && (
        <div className="image-upload-section">
          <h2>Step 1: Upload & Style Your Image</h2>
          <input
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            disabled={isLoading}
            className="file-input"
            id="image-upload"
          />
          <label htmlFor="image-upload" className="btn btn-upload">
            Choose Image
          </label>

          {polaroidImage && (
            <div className="polaroid-preview">
              <h3>Polaroid Preview:</h3>
              <div className="polaroid-container">
                <img src={polaroidImage} alt="Polaroid style" className="polaroid-image" />
              </div>
              <button onClick={downloadPolaroid} className="btn btn-download">
                Download Polaroid
              </button>
            </div>
          )}
        </div>
      )}

      {walletAddress && polaroidImage && (
        <div className="mint-section">
          <h2>Step 2: Create NFT Collection</h2>
          <button
            onClick={mintCollection}
            disabled={isLoading || !!collectionAddress}
            className="btn btn-mint"
          >
            {isLoading ? "Processing..." : collectionAddress ? "Collection Created" : "Mint NFT Collection"}
          </button>
          {collectionAddress && (
            <>
              <div className="collection-info">
                <p><strong>Collection Address:</strong></p>
                <p className="wallet-address">{collectionAddress}</p>
              </div>
              <button
                onClick={mintNFT}
                disabled={isLoading}
                className="btn btn-mint-nft"
              >
                {isLoading ? "Processing..." : "Mint NFT"}
              </button>
            </>
          )}
        </div>
      )}

      {status && (
        <div className={`status-message ${
          status.includes("✅") ? "status-success" :
          status.includes("❌") ? "status-error" :
          "status-info"
        }`}>
          <strong>Status:</strong> {status}
        </div>
      )}
    </div>
  );
}