terraform {
  required_version = ">= 1.14.7, < 2"
  required_providers {
    aws = { source = "hashicorp/aws", version = "6.40.0" }
    oci = { source = "oracle/oci", version = "7.20.0" }
  }
}

# This module describes alternative private hosts. Its only caller is terraform test.
variable "target" {
  type    = string
  default = "local"
  validation {
    condition     = contains(["local", "aws", "oci"], var.target)
    error_message = "Choose a single target."
  }
}

resource "aws_instance" "analytics" {
  count                       = var.target == "aws" ? 1 : 0
  ami                         = "ami-00000000000000000"
  instance_type               = "t4g.large"
  subnet_id                   = "subnet-00000000000000000"
  associate_public_ip_address = false
  metadata_options {
    http_tokens = "required"
  }
  root_block_device {
    encrypted             = true
    volume_type           = "gp3"
    volume_size           = 80
    delete_on_termination = false
  }
  tags = { Name = "gamepulse" }
}

resource "oci_core_instance" "analytics" {
  count               = var.target == "oci" ? 1 : 0
  availability_domain = "example:US-ASHBURN-AD-1"
  compartment_id      = "ocid1.compartment.oc1..example"
  display_name        = "gamepulse"
  shape               = "VM.Standard.A1.Flex"
  shape_config {
    ocpus         = 2
    memory_in_gbs = 12
  }
  source_details {
    source_type             = "image"
    source_id               = "ocid1.image.oc1.iad.example"
    boot_volume_size_in_gbs = 80
  }
  create_vnic_details {
    subnet_id        = "ocid1.subnet.oc1.iad.example"
    assign_public_ip = false
  }
  preserve_boot_volume = true
}
