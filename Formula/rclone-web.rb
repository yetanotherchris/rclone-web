class RcloneWeb < Formula
  desc "Web frontend for rclone to manage and run jobs from your browser"
  homepage "https://github.com/yetanotherchris/rclone-web"
  version "1.3.1"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.3.1/rclone-web-darwin-arm64.tar.gz"
      sha256 "03a518dc8de7de5830539407c91a9bbe4fd6494ea407898d58141630fa566822"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.3.1/rclone-web-darwin-amd64.tar.gz"
      sha256 "9d076acf248103c7582a37fdda3092b157758b0d46e257dd1be663b1feda3ce7"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.3.1/rclone-web-linux-arm64.tar.gz"
      sha256 "bfe4530d13d33229f8d18c9a998d19604912bcc3d3992e7b74f0e7cc121acf2d"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.3.1/rclone-web-linux-amd64.tar.gz"
      sha256 "0dd9a68b6fc95cb27b4dc1b914971084b7c8c2ddc331b3af1b6f30510d05ba99"
    end
  end

  def install
    bin.install "rclone-web-darwin-arm64" => "rclone-web" if OS.mac? && Hardware::CPU.arm?
    bin.install "rclone-web-darwin-amd64" => "rclone-web" if OS.mac? && !Hardware::CPU.arm?
    bin.install "rclone-web-linux-arm64" => "rclone-web" if OS.linux? && Hardware::CPU.arm?
    bin.install "rclone-web-linux-amd64" => "rclone-web" if OS.linux? && !Hardware::CPU.arm?
  end

  test do
    assert_match "rclone-web #{version}", shell_output("#{bin}/rclone-web --version")
  end
end